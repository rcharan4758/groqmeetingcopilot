import {reserve,coolDown,waitAfter} from "@/lib/free-ai";
import { isAuthorized } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: "Please sign in to use this meeting copilot.", code: "AUTH_REQUIRED" }, { status: 401 });
  }
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "GROQ_API_KEY is not configured on the server." }, { status: 500 });
  }

  try {
    const incoming = await request.formData();
    const audio = incoming.get("audio");
    if (!(audio instanceof File)) {
      return NextResponse.json({ error: "Audio file is missing." }, { status: 400 });
    }
    if (audio.size === 0) {
      return NextResponse.json({ text: "" });
    }
    // Keep uploads bounded. The browser sends short audio segments, not full recordings.
    if (audio.size > 4 * 1024 * 1024) {
      return NextResponse.json({ error: "Audio segment is too large. Try a shorter segment." }, { status: 413 });
    }

    const wait=reserve("Groq audio",8,90);
    if(wait)return NextResponse.json({error:"Cloud speech quota is limited. Switch to Local Whisper or try again later."},{status:429,headers:{"Retry-After":String(wait)}});
    const payload = new FormData();
    payload.append("file", audio, audio.name || "meeting-audio.webm");
    payload.append("model", "whisper-large-v3-turbo");
    payload.append("response_format", "json");
    payload.append("temperature", "0");

    const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: payload,
      cache: "no-store", signal: request.signal
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if(response.status===429){const wait=waitAfter(response.headers.get("retry-after"));coolDown("Groq audio",wait);return NextResponse.json({error:"Groq speech quota reached. Switch to Local Whisper or retry after the cooldown."},{status:429,headers:{"Retry-After":String(wait)}});}
      return NextResponse.json(
        { error: data?.error?.message || data?.message || "Groq transcription failed." },
        { status: response.status }
      );
    }

    return NextResponse.json({ text: typeof data.text === "string" ? data.text.trim() : "" });
  } catch (error) {
    console.error("Transcription route error:", error);
    return NextResponse.json({ error: "Unable to transcribe this audio segment." }, { status: 500 });
  }
}
