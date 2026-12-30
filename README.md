# Meeting Copilot v1.6.1 — Local speech + free-tier AI

The app listens to a microphone or an explicitly shared meeting tab, transcribes speech locally in your browser by default, detects questions or conversational prompts, and streams suggested first-person responses grounded in your resume. The transcript is secondary and collapsed by default. The AI never speaks into the meeting.

## Update an existing deployment

1. Extract this ZIP and copy the contents of the `groq-meeting-copilot` folder into the root of your existing GitHub repository.
2. Keep the repository private: the default professional profile contains resume-derived information. Do not commit real environment variables or confidential work details.
3. Commit and push using Git (the bundled model includes a file larger than the GitHub web uploader allows). Vercel should redeploy the Next.js app. Existing `APP_PASSWORD` and `GROQ_API_KEY` values remain valid. For optional cloud text fallback, create a free OpenRouter key and add `OPENROUTER_API_KEY` in Vercel. No new key is needed for the default local speech mode.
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
| GROQ_CHAT_MODEL | optional; default openai/gpt-oss-20b; openai/gpt-oss-120b also supported. Retired values fall back to the default. |
| OPENROUTER_API_KEY | optional; free text fallback using only openrouter/free |

Redeploy after changing environment variables. Model availability and quota depend on your Groq account. Keep your Groq account on the free plan; a paid account can still bill API usage. OpenRouter uses only its free router, with data collection denied; if no eligible free endpoint is available, it reports an error rather than selecting a paid model.

## Prepare the lightweight AI (Mac M2, 8 GB)
Use desktop Chrome/Edge. Sign in and choose **Local Whisper** (default), then click **Prepare local AI**. The first run downloads the included quantized English Whisper Tiny model (~42 MB) and pinned runtime (~22 MB) directly from your own deployment; no external model download or speech API key is required. The model files are bundled in the ZIP, with licenses and attribution. The browser caches model files where supported; allow a few minutes and storage space. The model uses WASM in a worker with one thread to reduce contention with your meeting, so latency depends on available RAM and CPU. It never uploads raw audio. Live questions, relevant text and resume context still go to Groq or the configured OpenRouter fallback; use only where allowed. This is not a fully offline assistant.

After preparation completes, select microphone or shared tab, acknowledge permission and click Start listening. Pause releases audio and the local worker; click Prepare again before resuming (cached model files can be reused). If local model setup fails, try a fresh browser session or explicitly choose Groq audio; this sends audio and has a limited quota. No automatic upload fallback occurs.

The app throttles automatic answer calls and cloud transcription, detects likely questions locally and applies conservative rolling limits in each server instance. This is best-effort (Vercel instances do not share a persistent ledger). Actual free-tier quotas are controlled by each provider and can change. On exhaustion automatic answers pause; text questions can be retried after the provider cooldown. No paid OpenRouter routes are used. No guarantee of uninterrupted one-hour speech recognition; test actual speech speed on the Mac before relying on it. For an hour-long meeting, local mode removes the Groq audio request bottleneck entirely.


## Personal AI mode

Choose **Personal AI** to chat normally or speak using your microphone outside meetings. Text answers stream back as a conversational AI rather than a draft in your voice. Meeting and personal conversation histories are separate while the tab remains open. Switching modes pauses capture and preserves each mode’s current history in memory. No speech playback is included.

## Quick test

1. Type **Tell me about yourself** into **Ask or test a question** and select Answer. Verify that the answer streams and is in first person, based on your actual profile.
2. Prepare the local AI, select Microphone only, confirm you have permission, and click Start listening. Say “Hi Raghu, how are you? Tell me about yourself.” Pause briefly.
3. Try “How do you handle failed SQS messages?” and a related follow-up question. The large Live Answer card should update automatically. Silence and ordinary discussion should usually not replace a useful answer.
4. Click **Open floating copilot**. On supporting desktop Chrome/Edge, this creates an always-on-top Document Picture-in-Picture window. Switch tabs and check whether updated answers arrive. On unsupported browsers it opens an ordinary popup instead, which is not always on top.
5. To listen to a meeting, choose Shared meeting tab / system audio, select the meeting tab in the sharing dialog and enable Share tab audio. Include your mic optionally; use headphones to avoid echo.
6. Use Pause listening to release capture and cancel queued AI calls. Resume from the main tab; browser permissions may be requested again. Sign out stops capture, closes the floating window, and clears the session cookie. Clear meeting removes transcript and answer history after confirmation.

The floating window includes the latest question and answer, copy, text-size controls, auto-answer toggle, pause and history. It is tied to the parent tab; leave that tab open. The transcript and recap are available in the main dashboard. Profile edits apply immediately and can be saved in the same browser with **Professional profile → Edit → Save profile**.

## Architecture and practical limits

- An AudioWorklet performs simple energy-based voice activity detection. It captures a segment after approximately 600 ms of quiet or splits uninterrupted speech every ~5 seconds. Audio is resampled to 16 kHz mono and passed to the local model worker by default; optional cloud mode encodes WAV and paces requests.
- Local Whisper transcribes each piece; the app combines chunks into speech turns, filters likely questions, and forwards relevant speech with the profile and recent answers to a streaming free-tier AI endpoint. The model decides whether a new complete question/greeting/request needs an answer or emits SKIP. Long continuous speech can cut across chunks, and detection can miss or duplicate questions. If needed use **Answer latest** or type a question.
- This is near-real-time, not a true continuous streaming speech model. Latency varies with pauses, model speed, network, browser throttling and rate limits. No speaker identification: mixed audio may include other participants and your own speech. Answer suggestions may be inaccurate and should be reviewed before use.
- Do not share the copilot's own tab as the meeting audio source. Tab capture requires consent and browser permission; screen/window/system audio varies by OS and browser. Native Chime/Teams/Zoom apps may not expose usable audio to a browser.
- An always-on-top window is supported only when the browser exposes Document Picture-in-Picture. It can be closed or interrupted by the OS/browser and may be visible during screen sharing. It is not an invisible overlay and does not bypass capture, proctoring or meeting controls.
- In local speech mode, raw audio stays on the device; selected text and context go to the configured cloud text providers. Optional Groq speech mode uploads short audio segments. This app does not save recordings or transcripts in a database. Answer history and transcript are in memory, and cleared on reload, logout or clear meeting. The saved profile is stored in localStorage (not encrypted). The default profile is server-rendered only after authentication, but remains part of the source code.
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

Unit checks cover fragmented SSE parsing, SKIP, interrupted replies, WAV encoding, local resampling, prompt filtering, synthetic speech/pause segmentation, rate limits and mock provider fallback. Test actual meeting audio, Groq account behavior and floating-window support on your own desktop before using it in a meeting.

Optional real browser speech regression: start the built app on port 3101 with test-only APP_PASSWORD=test-only-password, then run `CHROME_BIN=/path/to/chrome python3 tests/browser-local-smoke.py` (requires Python Playwright and ffmpeg with the flite filter). It blocks external HTTPS requests, loads bundled model assets, synthesizes a short test phrase, and verifies the actual worker's transcription.

## Interview handbook (v1.3.0)

The app now ships with **164 original interview practice Q&As**, including 20 personalized entries based on the existing resume profile. These are common topic-based practice prompts, not an exhaustive list of proprietary or leaked questions from any employer. The personalized starter entries are sent only after sign-in; a changed profile hides those entries until the original profile is restored. Generic technical preparation remains available.

In Meeting copilot mode, **Interview knowledge bank** searches the browser's preloaded handbook and learned answers before requesting the cloud AI. Exact aliases and conservative keyword overlap can answer locally without using the API. Novel or ambiguous prompts use the model; relevant starter references are supplied as context instead of the full handbook. A limited, conservative matcher is intentionally preferred to falsely reusing an unrelated answer; it is not a semantic embedding model or model fine-tuning.

Standalone new interview questions that receive complete model answers can be saved automatically in this browser, scoped to your current profile. Context-sensitive questions, dynamic facts, compensation and follow-ups are not automatically learned; a saved answer is labeled as a **Learned draft** until you review it. Exact repeat questions reuse the draft without calling the model. Review/edit or forget learned entries in the handbook; **Ask AI instead** bypasses the local lookup if a saved answer is inadequate. Export a JSON copy of the handbook and learned answers for backup. No automatic cross-device synchronization or import is included. Browser storage is not encrypted and survives logout: clear learned entries on a shared device. Personal AI mode retains its normal conversational behavior and does not answer in your voice using the bank.

The handbook is based on common interview preparation topics, including Amazon's public software development interview prep guidance (https://www.amazon.jobs/content/en-gb/how-we-hire/interview-prep/software-development-topics), Oracle Java concurrency and collections tutorials (https://docs.oracle.com/javase/tutorial/essential/concurrency/ and https://docs.oracle.com/javase/tutorial/collections/) and AWS SQS documentation (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). The answers are original practice drafts. Verify personal examples, technical version-specific details and metrics; use assistance only where permitted.

Browser knowledge regression: start the app at port 3101 with APP_PASSWORD=test-only-password, then run `CHROME_BIN=/path/to/chrome python3 tests/browser-knowledge-smoke.py`. It intercepts the text AI endpoint and verifies zero requests for known questions, one for a new prompt, no new request for a repeat after reload, and explicit AI bypass.

## Career Studio (v1.4.0)

Sign in and select **Career studio**. The live meeting capture is paused and any floating window is closed while you practice. No new API keys or subscriptions are required.

- **Job preparation:** Paste a job description for local skill matching, resume evidence, an introduction outline and practice questions. This is a keyword-based aid, not ATS scoring or a measure of your qualifications. The description stays in the current studio session.
- **STAR stories:** Seven resume-based starter drafts for the original profile, with facts and outcomes to verify. Edit and save them, add personal examples, mark reviewed stories, and practice them. No invented metrics. A changed profile uses a separate story bank.
- **Mock interview:** Recruiter, behavioral, Java/backend technical, system design, coding and mixed tracks; original company-focus prompts, not leaked or guaranteed interview questions. Choose 3, 5 or 8 questions. Type or dictate up to 90 seconds locally with the bundled Whisper model. Reference answers appear after submission; word counts, keyword overlap, timing estimates and STAR signals are heuristics, not correctness grades. No code execution. Optionally request more detailed cloud coach feedback using the existing Groq/OpenRouter configuration. This sends question, answer, reference and profile text to the provider, with rate limits and availability subject to your account. The local option works without a text API.
- **History:** Up to 50 submitted answers and optional AI feedback are stored in localStorage scoped to the active profile. Stories are stored in the same browser. Clearing browser storage removes these edits, and signing out does not erase them; use the Clear history and Restore starter stories controls or clear site data on shared devices.

Use this as preparation for interviews; only use assistance during real interviews where it is permitted. Review all profile-based claims before using them.

## Assessment Studio (v1.5.0)

Sign in and open **Assessment studio**. The meeting capture and its floating window are paused first. No new API key is required.

- **Timed practice:** 1,560 original parameterized multiple-choice drill variants (13 templates × 120) on Java, algorithms, SQL, Spring, AWS, backend, distributed systems, system design, DevOps, AI and aptitude. Platform labels are practice organization, not replicas of proprietary tools, real exams, or a promise of current employer formats. The timer runs even when you switch studio tabs. Results, misses and adaptive practice are local to this browser.
- **Knowledge bank:** Search the existing technical interview explanations. The preloaded bank is separate from the generated drills.
- **Coding playground:** JavaScript functions execute in an isolated opaque-origin sandboxed iframe/worker, with a two-second timeout and network disabled; never run arbitrary code on Vercel. Java/Python/SQL are edit-and-review only; run them with your own local compiler/database. Five coding exercises and a SQL aggregation exercise have examples. JavaScript supports optional JSON test arguments and expected output.
- **Authorized reference:** Only use on your practice material or with explicit permission for screen sharing **and external AI**. Check the permission box, share a tab (browser sharing picker), and press **Read shared frame**; or choose a local screenshot. The English Tesseract OCR runs in the browser using bundled assets, with a visible preview and no image upload. Review OCR text, remove irrelevant or confidential material, and press **Search local bank**. A related result is not guaranteed to answer the question. A normal Chrome Document Picture-in-Picture window displays the same results. No hidden overlay, automated exam submission, proctoring bypass, or continuous background screen analysis. Stop sharing or leave the reference tab to release capture. Optional **Request AI explanation** sends only the reviewed question text to Groq/OpenRouter; save selected explanations manually as unverified drafts. The original questions and screen images are not automatically stored.
- Tesseract.js 7, its core, and English traineddata are bundled under public/ocr with licenses. No CDN or paid vision API is needed. Screen sharing/PiP capability depends on browser/platform; screenshot upload and text entry are alternatives.

The assessment studio is separate from existing meeting and career features. The practice bank is meant to help you develop your own skills; always follow each employer's rules.

## v1.5.1 — Guided study and floating reference

- **Guided study** is a separate learning deck using only built-in MCQs, technical concepts and original coding exercises. Answers and explanations are immediately visible, and an optional timer advances the deck. The study deck can open a visible Chrome Document Picture-in-Picture window and read the current answer aloud with a local English system voice, if available. It makes zero AI API calls and does not change timed-assessment scoring.
- **Authorized reference** now includes manual capture, editable recognized text, local lookup, and explicit cloud explanation controls in the floating reference window as well as the main workspace. Capture remains user-triggered and reviewed; no external automatic answer feed. A new capture or text edit invalidates prior results and aborts outstanding cloud requests so stale answers cannot replace the new query.
- Use external reference tools only on practice material or when the assessment provider expressly permits screen sharing and external AI. These normal visible windows do not circumvent proctoring or screen recording.

## v1.5.2 — Readable floating reference and manual OCR region
Assessment floating windows now have their own light color scheme. The manual capture area selector lets you exclude irrelevant regions, e.g. a left-side question pane instead of a neighboring editor. It only applies to a user-triggered shared-frame scan; local file uploads still read the full image. Review recognized text before searching or requesting an AI explanation. Select Java (default), Python, JavaScript, SQL, or conceptual explanations. AI examples appear as readable, formatted code blocks. Cached drafts are language-specific; weak related reference hits are no longer displayed. The existing explicit permission and manual review requirements remain. No automatic external assessment solver or proctoring bypass.

### Visual practice review (1.6.0)

Assessment studio → **Authorized reference** → **Visual practice** lets you upload a saved PNG, JPEG or WebP practice image after attempting the question. Enter the question and your attempt, choose a provider, inspect the preview, and explicitly confirm review. The explanation identifies visual labels, values, calculations and uncertainty. This is a separate study tool, not an automatic shared-screen solver; no live screen frames are sent to the vision provider. The existing authorized floating reference puts any manually requested text explanation above the collapsible OCR query. Java is used only for coding questions.

**Vercel:** add `OPENROUTER_API_KEY` (if not already configured) for the optional free cloud vision path. It exclusively uses `openrouter/free` and shares the existing app's OpenRouter request budget; no paid model fallback. A free image-capable endpoint might not be available, and free quotas can change. Explicitly approved image and question/attempt text leave the browser; crop sensitive material first.

**Mac local development:** install Ollama, run `ollama pull gemma3:4b`, and keep Ollama running locally. In the extracted project, set `ENABLE_LOCAL_VISION=true` in `.env.local` along with your existing password and any optional keys. Run `npm install` then `npm run dev`, open the local app and select Local Ollama. The local option only runs with the Next.js development server; a Vercel deployment cannot reach your laptop's Ollama. The 4B model is about 3.4 GB on disk and may be slow or memory-constrained on an 8 GB M2; close other memory-heavy apps. No automatic cloud fallback.

The browser resizes the selected image to a maximum 1800px side and limits the encoded image to 2 MiB. Review charts against the original image: vision models can confuse axes, units or bar heights. A manually saved review is keyed to the exact normalized image, question and attempt; only the hash and explanation are stored locally, not the image itself. Repeating the same review can reuse the saved result without provider calls. Clear saved reviews from the Visual practice screen.

### v1.6.1 — Consolidated reference and guided study

- The separate Visual practice tab has been removed. Open **Authorized reference** in Assessment Studio and scroll to Visual practice below the text reference controls. End the reference session first if permission is enabled; saved-image review is available separately from an active sharing session. Upload your own saved practice image and attempt; no shared frame is sent to the vision endpoint.
- Existing manual OCR and reviewed text requests remain in the visible floating reference. The sticky header keeps Read shared frame and Stop sharing accessible above the answer. There is no automatic external screen monitoring or solving.
- Guided study can now start auto advance directly with one button. Select Chart practice for 24 original generated chart questions, including comparisons and totals. The deck and floating study panel use local data, make no AI calls and never read external screens.
- The app footer now reads the version straight from package.json. Existing profile, auth, text/visual review caches and AI configuration remain unchanged.
