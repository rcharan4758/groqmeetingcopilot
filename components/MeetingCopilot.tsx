"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type TranscriptEntry = { id: string; text: string; time: string };
type ChatEntry = { role: "user" | "assistant"; content: string; id: string };

const DEFAULT_PROFILE_CONTEXT = `PROFESSIONAL PROFILE
Senior Software Engineer with 9+ years of experience building and operating Java/Spring Boot services on AWS for enterprise platforms. Strongest in asynchronous, queue-driven systems, failure recovery, legacy integration retirement, production incident investigation, and end-to-end delivery.

CORE SKILLS
Java 8/11/17/21, SQL, TypeScript/JavaScript, Python, Spring Boot, Spring Cloud, Hibernate/JPA, REST, microservices, event-driven design, idempotency and retry patterns, SSE, AWS SQS/SNS/Lambda/S3/EC2/SES/API Gateway/CloudWatch, PostgreSQL, MySQL, MongoDB, OpenSearch/Elasticsearch, Docker, Kubernetes, Jenkins, Argo CD, Maven, Git, Splunk, feature flags, TDD, React, Redux.

CURRENT ROLE — GARTNER (Senior Software Engineer, Feb 2023–Present)
- Work on ISUB, a platform handling roughly 200,000 submissions per month. Replaced Lambda invocations in the client-submission pipeline with direct service calls behind a feature flag, then retired legacy Siebel and Lambda-suppression paths. Led impact analysis for the Siebel/Salesforce sunset across six applications and moved reference-number lookup from a legacy table to OpenSearch.
- Designed a priority-based bulk retry API for failed asynchronous submissions, and fixed double-serialized SQS payloads and an audit status contract causing duplicate failure rows.
- Designed and delivered the GenAI Submission Assistant: React/Redux guided-chat UI, SSE streaming client, and mock SSE server. Instrumented adoption and designed payload tracking for edit/override rates.
- Investigated production incidents across audit tables, Splunk, SQS, and Salesforce; traced issues to root cause.
- Designed Java-only accent-insensitive expert matching when a database change was not accepted.
- Upgraded Java 17 to 21, diagnosed JVM segfaults restarting pods, restructured a queue-monitoring service around Spring profiles, and leading backend review of a Python MIRA service.

PREVIOUS EXPERIENCE
- Morgan Stanley (Senior Software Development Engineer, Sep 2022–Feb 2023): Java/Spring Boot services, REST microservices, AWS event-driven workflows, trading operations/client data pipelines, and Capital Calculation data migration to Snowflake.
- Optimoz (Senior Software Developer, Oct 2021–Aug 2022): Java/Spring Boot microservices on AWS, MongoDB models, Elasticsearch analytics, Jenkins/Docker CI/CD.
- WiseDesign (Software Developer, Jan 2017–Oct 2021): Java/J2EE, Spring MVC, Hibernate, MySQL, REST/SOAP, SQL tuning, end-to-end delivery, and mentoring.
- Amazon (Software Development Engineer, Jan 2015–Dec 2015): Java backend services on AWS EC2/S3/SQS, design/code reviews, and production on-call.

SELECTED PROJECTS
- llmlab: Python/FastAPI LLM systems lab with access-controlled hybrid RAG, graph RAG, evaluation harness, self-healing gateway, and multi-agent research assistant.
- Pulse: Java 21, Spring Boot, Reactor, Kafka reactive event pipeline with per-partition ordering, at-least-once delivery, idempotent processing, retries, dead-letter topic, and SSE stats.
- Product apps: React, Supabase, Clerk, Stripe, Groq and Vercel applications including ResumeMatch, StreamPulse, Executive Morning Brief, PDF Pro Tools, and Vice Kings.

GUIDANCE
Use this profile as background when helping draft meeting responses. Do not claim the user personally completed work unless the meeting context or this profile supports it. Do not invent project status, commitments, metrics, ownership, or delivery dates. Ask for clarification when current status is unknown.`;

export default function MeetingCopilot() {
  const [authenticated, setAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [appPassword, setAppPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [source, setSource] = useState<"tab" | "mic">("tab");
  const [includeMic, setIncludeMic] = useState(false);
  const [status, setStatus] = useState("Ready");
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [suggestion, setSuggestion] = useState("");
  const [chat, setChat] = useState<ChatEntry[]>([]);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState("");
  const [showSetup, setShowSetup] = useState(true);
  const [autoSuggest, setAutoSuggest] = useState(true);
  const [profileContext, setProfileContext] = useState(DEFAULT_PROFILE_CONTEXT);
  const [profileSaved, setProfileSaved] = useState(false);
  const [showProfile, setShowProfile] = useState(false);

  const activeRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptRef = useRef("");
  const lastSuggestionAtRef = useRef(0);
  const suggestionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRef = useRef(Promise.resolve());

  useEffect(() => {
    try {
      const savedProfile = window.localStorage.getItem("meeting-copilot-profile-context");
      if (savedProfile) setProfileContext(savedProfile);
    } catch { /* local storage may be unavailable */ }
  }, []);

  useEffect(() => {
    fetch("/api/auth")
      .then((response) => response.json())
      .then((data) => {
        setAuthenticated(Boolean(data.authenticated));
        if (!data.configured) setLoginError("APP_PASSWORD is missing. Add it to your Vercel environment variables.");
      })
      .catch(() => setLoginError("Could not verify your session. Refresh the page."))
      .finally(() => setAuthReady(true));
  }, []);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    setLoginError("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: appPassword })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Sign-in failed.");
      setAuthenticated(true);
      setAppPassword("");
    } catch (e) {
      setLoginError(e instanceof Error ? e.message : "Sign-in failed.");
    }
  };

  const fullTranscript = transcript.map((entry) => entry.text).join(" ");
  useEffect(() => { transcriptRef.current = fullTranscript; }, [fullTranscript]);

  const requestAssistant = useCallback(async (mode: "suggest" | "chat" | "summary", questionText = "") => {
    const response = await fetch("/api/assistant", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode,
        transcript: transcriptRef.current,
        question: questionText,
        history: chat.slice(-6).map(({ role, content }) => ({ role, content })),
        profileContext
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "AI request failed.");
    return String(data.answer || "");
  }, [chat, profileContext]);

  const saveProfile = () => {
    try {
      window.localStorage.setItem("meeting-copilot-profile-context", profileContext);
      setProfileSaved(true);
      window.setTimeout(() => setProfileSaved(false), 2200);
    } catch {
      setError("Could not save your profile in this browser. Check browser storage settings.");
    }
  };

  const resetProfile = () => {
    setProfileContext(DEFAULT_PROFILE_CONTEXT);
    try { window.localStorage.removeItem("meeting-copilot-profile-context"); } catch { /* ignore */ }
    setProfileSaved(false);
  };

  const queueSuggestion = useCallback(() => {
    if (!autoSuggest || !activeRef.current) return;
    if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
    suggestionTimerRef.current = setTimeout(async () => {
      const current = transcriptRef.current;
      if (current.length < 35 || current.length - lastSuggestionAtRef.current < 80) return;
      lastSuggestionAtRef.current = current.length;
      try {
        const result = await requestAssistant("suggest");
        if (activeRef.current && result) setSuggestion(result);
      } catch (e) {
        console.error(e);
      }
    }, 2600);
  }, [autoSuggest, requestAssistant]);

  const transcribeBlob = useCallback(async (blob: Blob) => {
    if (blob.size < 1500) return;
    const form = new FormData();
    form.append("audio", blob, "meeting-segment.webm");
    const response = await fetch("/api/transcribe", { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Transcription failed.");
    const text = String(data.text || "").trim();
    if (!text) return;

    setTranscript((current) => {
      // Whisper chunks can repeat a few words at segment boundaries; remove a short overlap.
      const previous = current[current.length - 1]?.text || "";
      const wordsA = previous.split(/\s+/);
      const wordsB = text.split(/\s+/);
      let overlap = 0;
      for (let n = Math.min(8, wordsA.length, wordsB.length); n > 0; n--) {
        if (wordsA.slice(-n).join(" ").toLowerCase() === wordsB.slice(0, n).join(" ").toLowerCase()) {
          overlap = n;
          break;
        }
      }
      const cleaned = wordsB.slice(overlap).join(" ").trim();
      if (!cleaned) return current;
      return [...current, {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        text: cleaned,
        time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      }];
    });
  }, []);

  const startRecorderLoop = useCallback(async (audioStream: MediaStream) => {
    activeRef.current = true;
    setIsListening(true);
    setStatus("Listening to meeting audio");

    const loop = async () => {
      if (!activeRef.current) return;
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(audioStream, { mimeType });
      } catch {
        recorder = new MediaRecorder(audioStream);
      }
      const chunks: BlobPart[] = [];
      const stopped = new Promise<void>((resolve) => {
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.push(event.data);
        };
        recorder.onstop = () => resolve();
        recorder.onerror = () => resolve();
      });

      recorder.start();
      timerRef.current = setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 7000);
      await stopped;
      if (timerRef.current) clearTimeout(timerRef.current);

      if (activeRef.current && chunks.length) {
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        // Process segments in order to keep transcript chronology stable.
        queueRef.current = queueRef.current
          .then(() => transcribeBlob(blob))
          .then(() => { queueSuggestion(); })
          .catch((e) => {
            console.error(e);
            setError(e instanceof Error ? e.message : "Audio transcription failed.");
          });
      }
      if (activeRef.current) void loop();
    };

    void loop();
  }, [queueSuggestion, transcribeBlob]);

  const start = async () => {
    setError("");
    setSummary("");
    try {
      let displayStream: MediaStream | null = null;
      let microphoneStream: MediaStream | null = null;

      if (source === "tab") {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          throw new Error("This browser does not support tab audio sharing. Try the latest Chrome or Edge.");
        }
        displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true
        });
        if (displayStream.getAudioTracks().length === 0) {
          displayStream.getTracks().forEach((track) => track.stop());
          throw new Error("No shared audio was received. In the share dialog, choose your meeting tab and enable 'Share tab audio'.");
        }
      }

      if (source === "mic" || includeMic) {
        microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        micRef.current = microphoneStream;
      }

      const context = new AudioContext();
      audioContextRef.current = context;
      await context.resume();
      const destination = context.createMediaStreamDestination();

      if (displayStream) {
        const displayAudio = new MediaStream(displayStream.getAudioTracks());
        context.createMediaStreamSource(displayAudio).connect(destination);
        streamRef.current = displayStream;
      }
      if (microphoneStream) {
        context.createMediaStreamSource(microphoneStream).connect(destination);
      }

      const combined = destination.stream;
      if (!combined.getAudioTracks().length) throw new Error("No audio source is available.");
      setShowSetup(false);
      await startRecorderLoop(combined);

      if (displayStream) {
        displayStream.getVideoTracks().forEach((track) => {
          track.onended = () => stop();
        });
      }
    } catch (e) {
      stop();
      setError(e instanceof Error ? e.message : "Could not start audio capture.");
    }
  };

  const stop = useCallback(() => {
    activeRef.current = false;
    setIsListening(false);
    setStatus("Paused");
    if (timerRef.current) clearTimeout(timerRef.current);
    if (suggestionTimerRef.current) clearTimeout(suggestionTimerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    micRef.current = null;
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      void audioContextRef.current.close();
    }
    audioContextRef.current = null;
  }, []);

  useEffect(() => () => {
    activeRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current?.getTracks().forEach((track) => track.stop());
    if (audioContextRef.current && audioContextRef.current.state !== "closed") {
      void audioContextRef.current.close();
    }
  }, []);

  const ask = async (event: FormEvent) => {
    event.preventDefault();
    if (!question.trim()) return;
    const q = question.trim();
    setQuestion("");
    setChat((items) => [...items, { role: "user", content: q, id: `u-${Date.now()}` }]);
    setBusy(true);
    try {
      const answer = await requestAssistant("chat", q);
      setChat((items) => [...items, { role: "assistant", content: answer, id: `a-${Date.now()}` }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not get an answer.");
    } finally {
      setBusy(false);
    }
  };

  const makeSummary = async () => {
    setBusy(true);
    setError("");
    try {
      setSummary(await requestAssistant("summary"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not summarize.");
    } finally {
      setBusy(false);
    }
  };

  const clearMeeting = () => {
    stop();
    setTranscript([]);
    setSuggestion("");
    setChat([]);
    setSummary("");
    transcriptRef.current = "";
    lastSuggestionAtRef.current = 0;
    setShowSetup(true);
    setStatus("Ready");
  };

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark">✳</span><span>Meeting<span className="brand-light">Copilot</span></span></a>
        <div className="topbar-right"><span className="privacy-dot" /> Private session <span className="topbar-divider">|</span><span className="powered">Powered by Groq</span></div>
      </header>

      <section className="hero">
        <div className="eyebrow"><span className="eyebrow-line" /> YOUR REAL-TIME MEETING ASSISTANT</div>
        <h1>Stay present.<br /><span>Think one step ahead.</span></h1>
        <p className="hero-copy">A private AI copilot that follows the conversation, explains the context, and helps you find the right words.</p>
      </section>

      <section className="panel profile-panel">
        <div className="profile-heading">
          <div><div className="panel-kicker">PERSONAL CONTEXT</div><h2>My professional profile</h2><p className="muted small">Your resume has been converted into a working profile. Edit it with current projects, priorities, and recent accomplishments.</p></div>
          <button className="small-button" onClick={() => setShowProfile((value) => !value)}>{showProfile ? "Hide profile" : "Edit profile"}</button>
        </div>
        {showProfile && <div className="profile-editor">
          <textarea value={profileContext} onChange={(e) => setProfileContext(e.target.value)} aria-label="Professional profile and work context" />
          <div className="profile-actions"><span className="fine-print profile-note">Saved in this browser only. Sent to Groq with assistant requests to personalize suggestions.</span><button className="text-button" onClick={resetProfile}>Reset to resume profile</button><button className="small-button" onClick={saveProfile}>{profileSaved ? "Saved ✓" : "Save profile"}</button></div>
        </div>}
      </section>

      <section className="workspace">
        <div className="left-column">
          <div className="panel session-panel">
            <div className="panel-heading">
              <div><div className="panel-kicker">SESSION</div><h2>Meeting audio</h2></div>
              <span className={`status-pill ${isListening ? "live" : ""}`}><span className="status-dot" />{status}</span>
            </div>

            {showSetup && !isListening ? (
              <div className="setup-content">
                <p className="muted">Choose what the copilot should hear. Your browser will ask for permission.</p>
                <label className={`source-option ${source === "tab" ? "selected" : ""}`}>
                  <input type="radio" name="source" checked={source === "tab"} onChange={() => setSource("tab")} />
                  <span className="source-icon">▣</span>
                  <span className="source-text"><strong>Meeting tab audio</strong><small>Share your Teams, Zoom or Meet browser tab and enable tab audio.</small></span>
                </label>
                <label className={`source-option ${source === "mic" ? "selected" : ""}`}>
                  <input type="radio" name="source" checked={source === "mic"} onChange={() => setSource("mic")} />
                  <span className="source-icon">⌁</span>
                  <span className="source-text"><strong>Microphone only</strong><small>Capture nearby conversation through your computer microphone.</small></span>
                </label>
                {source === "tab" && (
                  <label className="toggle-row">
                    <input type="checkbox" checked={includeMic} onChange={(e) => setIncludeMic(e.target.checked)} />
                    <span>Also include my microphone</span>
                  </label>
                )}
                <button className="primary-button full" onClick={start}>Start listening <span>→</span></button>
                <p className="fine-print">Audio is sent to your configured Groq account for transcription. This app does not save audio recordings.</p>
              </div>
            ) : (
              <div className="active-session">
                <div className="waveform" aria-label="Audio session active">
                  {Array.from({ length: 34 }).map((_, i) => <i key={i} style={{ animationDelay: `${(i % 9) * -0.13}s`, height: `${12 + ((i * 17) % 35)}px` }} />)}
                </div>
                <p className="listening-title">{isListening ? "Listening to the conversation" : "Session stopped"}</p>
                <p className="muted small">Transcription is processed in short audio segments.</p>
                <button className="secondary-button full" onClick={stop}>Stop listening</button>
                <button className="text-button" onClick={clearMeeting}>End session & clear notes</button>
              </div>
            )}
            {error && <div className="error-box" role="alert">{error}</div>}
          </div>

          <div className="panel transcript-panel">
            <div className="panel-heading">
              <div><div className="panel-kicker">LIVE CAPTURE</div><h2>Meeting transcript</h2></div>
              <span className="count-label">{transcript.length} segments</span>
            </div>
            <div className="transcript-feed">
              {transcript.length === 0 ? (
                <div className="empty-state"><div className="empty-icon">≋</div><strong>Your transcript will appear here</strong><span>Start a session and share meeting audio to see the conversation.</span></div>
              ) : transcript.map((entry) => (
                <article className="transcript-entry" key={entry.id}>
                  <time>{entry.time}</time><p>{entry.text}</p>
                </article>
              ))}
            </div>
            {transcript.length > 0 && <div className="transcript-footer"><span>Latest transcript appears at the bottom</span><button onClick={() => navigator.clipboard?.writeText(fullTranscript)}>Copy transcript</button></div>}
          </div>
        </div>

        <div className="right-column">
          <div className="panel suggestions-panel">
            <div className="panel-heading">
              <div><div className="panel-kicker">REAL-TIME INTELLIGENCE</div><h2>Copilot suggestions</h2></div>
              <span className="sparkle">✳</span>
            </div>
            <label className="toggle-row compact">
              <input type="checkbox" checked={autoSuggest} onChange={(e) => setAutoSuggest(e.target.checked)} />
              <span>Generate suggestions automatically</span>
            </label>
            <div className="suggestion-content">
              {suggestion ? (
                <div className="answer-text">{suggestion.split("\n").map((line, i) => line.trim() ? <p key={i}>{line}</p> : <br key={i} />)}</div>
              ) : (
                <div className="empty-state suggestion-empty"><div className="empty-icon">✧</div><strong>Useful suggestions, right on time</strong><span>As the conversation develops, the copilot will suggest concise responses or useful context.</span></div>
              )}
            </div>
            <div className="panel-bottom-note">Suggestions are private to this browser window.</div>
          </div>

          <div className="panel ask-panel">
            <div className="panel-heading">
              <div><div className="panel-kicker">PRIVATE ASSISTANT</div><h2>Ask about the meeting</h2></div>
            </div>
            <div className="chat-feed">
              {chat.length === 0 ? <div className="chat-placeholder">Try: “What is my manager asking me to deliver?”</div> : chat.map((item) => (
                <div className={`chat-message ${item.role}`} key={item.id}><span>{item.role === "user" ? "YOU" : "COPILOT"}</span><p>{item.content}</p></div>
              ))}
              {busy && <div className="thinking"><span /> Thinking through the context…</div>}
            </div>
            <form className="ask-form" onSubmit={ask}>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask a private question…" aria-label="Ask a question about the meeting" />
              <button type="submit" disabled={busy || !question.trim()} aria-label="Send question">↑</button>
            </form>
          </div>

          <div className="panel summary-panel">
            <div className="summary-row"><div><div className="panel-kicker">AFTER THE MEETING</div><h2>Meeting recap</h2></div><button className="small-button" onClick={makeSummary} disabled={busy || transcript.length === 0}>Generate ↗</button></div>
            {summary ? <div className="answer-text summary-text">{summary.split("\n").map((line, i) => line.trim() ? <p key={i}>{line}</p> : <br key={i} />)}</div> : <p className="muted small">Create a summary of key points, decisions, action items and open questions.</p>}
          </div>
        </div>
      </section>

      <footer className="footer">
        <span>Meeting Copilot · Built with Next.js + Groq</span>
        <span>Use only where meeting recording/transcription is permitted. Inform participants and follow your organization's policies.</span>
      </footer>
    </main>
  );
}
