# Meeting Copilot v1.1.0 — Live personalized answers

The app listens to a microphone or an explicitly shared meeting tab, sends short voice segments to Groq Whisper, detects questions or conversational prompts, and streams suggested first-person responses grounded in your resume. The transcript is secondary and collapsed by default. The AI never speaks into the meeting.

## Update an existing deployment

1. Extract this ZIP and copy the contents of the `groq-meeting-copilot` folder into the root of your existing GitHub repository.
2. Keep the repository private: the default professional profile contains resume-derived information. Do not commit real environment variables or confidential work details.
3. Commit and push. Vercel should redeploy the Next.js app. Existing `APP_PASSWORD` and `GROQ_API_KEY` values remain valid; no new variables or external services are needed.
4. Open the deployed URL and sign in.

## Run locally

Node.js 20.9+ and npm required (Node 22 recommended).

```bash
npm ci
cp .env.example .env.local
# Edit .env.local, then:
npm run dev
```

Open http://localhost:3000. For new Vercel deployment, create/import a private GitHub repository with the project at its root, select Next.js (automatically detected), and configure these server-side environment variables:

| Variable | Value |
|---|---|
| APP_PASSWORD | long unique password you choose (required) |
| GROQ_API_KEY | your Groq key (required) |
| GROQ_CHAT_MODEL | optional; default llama-3.3-70b-versatile |
| GROQ_TRANSCRIPTION_MODEL | optional; default whisper-large-v3-turbo |

Redeploy after changing environment variables. Model availability and quota depend on your Groq account.

## Personal AI mode

Choose **Personal AI** to chat normally or speak using your microphone outside meetings. Text answers stream back as a conversational AI rather than a draft in your voice. Meeting and personal conversation histories are separate while the tab remains open. Switching modes pauses capture and preserves each mode’s current history in memory. No speech playback is included.

## Quick test

1. Type **Tell me about yourself** into **Ask or test a question** and select Answer. Verify that the answer streams and is in first person, based on your actual profile.
2. Select Microphone only, confirm you have permission, and click Start listening. Say “Hi Raghu, how are you? Tell me about yourself.” Pause briefly.
3. Try “How do you handle failed SQS messages?” and a related follow-up question. The large Live Answer card should update automatically. Silence and ordinary discussion should usually not replace a useful answer.
4. Click **Open floating copilot**. On supporting desktop Chrome/Edge, this creates an always-on-top Document Picture-in-Picture window. Switch tabs and check whether updated answers arrive. On unsupported browsers it opens an ordinary popup instead, which is not always on top.
5. To listen to a meeting, choose Shared meeting tab / system audio, select the meeting tab in the sharing dialog and enable Share tab audio. Include your mic optionally; use headphones to avoid echo.
6. Use Pause listening to release capture and cancel queued AI calls. Resume from the main tab; browser permissions may be requested again. Sign out stops capture, closes the floating window, and clears the session cookie. Clear meeting removes transcript and answer history after confirmation.

The floating window includes the latest question and answer, copy, text-size controls, auto-answer toggle, pause and history. It is tied to the parent tab; leave that tab open. The transcript and recap are available in the main dashboard. Profile edits apply immediately and can be saved in the same browser with **Professional profile → Edit → Save profile**.

## Architecture and practical limits

- An AudioWorklet performs simple energy-based voice activity detection. It captures a segment after approximately 600 ms of quiet or splits uninterrupted speech every ~5 seconds. A 16 kHz mono WAV is sent with each segment.
- Groq Whisper transcribes each piece; the app maintains recent text context and forwards new speech with the profile and recent answers to a streaming Groq LLM endpoint. The model decides whether a new complete question/greeting/request needs an answer or emits SKIP. Long continuous speech can cut across chunks, and detection can miss or duplicate questions. If needed use **Answer latest** or type a question.
- This is near-real-time, not a true continuous streaming speech model. Latency varies with pauses, model speed, network, browser throttling and rate limits. No speaker identification: mixed audio may include other participants and your own speech. Answer suggestions may be inaccurate and should be reviewed before use.
- Do not share the copilot's own tab as the meeting audio source. Tab capture requires consent and browser permission; screen/window/system audio varies by OS and browser. Native Chime/Teams/Zoom apps may not expose usable audio to a browser.
- An always-on-top window is supported only when the browser exposes Document Picture-in-Picture. It can be closed or interrupted by the OS/browser and may be visible during screen sharing. It is not an invisible overlay and does not bypass capture, proctoring or meeting controls.
- Audio and context go to Groq for processing. This app does not save recordings or transcripts in a database. Answer history and transcript are in memory, and cleared on reload, logout or clear meeting. The saved profile is stored in localStorage (not encrypted). The default profile is server-rendered only after authentication, but remains part of the source code.
- Inform people and obtain required permission for recording/transcription/AI assistance. Follow company policy; avoid sending confidential or customer-protected information to external AI providers.
- The password gate protects all AI routes and the dashboard. Sessions last 12 hours. For shared or public deployments, add managed identity, rate limiting and quotas.

## API routes

- POST /api/transcribe — multipart audio → Groq speech transcription.
- POST /api/live — new speech, preceding context, resume and recent answers → streamed question and first-person answer, or SKIP.
- POST /api/assistant — previous chat/suggestion/summary route; recap is retained.
- GET / POST / DELETE /api/auth — session status, sign-in, sign-out.

## Checks

```bash
npm test
npm run lint
npm run build
```

Unit checks cover fragmented SSE parsing, SKIP, interrupted replies, WAV encoding, synthetic speech/pause segmentation. Test actual meeting audio, Groq account behavior and floating-window support on your own desktop before using it in a meeting.
