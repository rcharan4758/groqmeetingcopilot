import { NextRequest, NextResponse } from "next/server";
import { createSessionToken, COOKIE_NAME, isAuthorized, SESSION_SECONDS } from "@/lib/auth";
import { timingSafeEqual } from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ authenticated: await isAuthorized(), configured: Boolean(process.env.APP_PASSWORD) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const configuredPassword = process.env.APP_PASSWORD;
  if (!configuredPassword) {
    return NextResponse.json({ error: "Set APP_PASSWORD in your environment variables before using this app." }, { status: 500 });
  }
  const body = await request.json().catch(() => ({}));
  const supplied = String(body.password || "");
  const a = Buffer.from(supplied);
  const b = Buffer.from(configuredPassword);
  const valid = a.length === b.length && timingSafeEqual(a, b);
  if (!valid) return NextResponse.json({ error: "Incorrect password." }, { status: 401 });

  const token = createSessionToken();
  const response = NextResponse.json({ authenticated: true });
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_SECONDS
  });
  return response;
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(COOKIE_NAME, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 0 });
  return response;
}
