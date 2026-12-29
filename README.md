# Meeting Copilot (Groq + Next.js)

A Vercel-deployable first version of a browser-based meeting copilot. It captures audio that the user explicitly shares, transcribes short segments with Groq Whisper, and uses a Groq chat model to produce private suggestions, answer questions about the meeting, and generate a recap.

## What this version does

- Share a browser tab with audio (for example, a Teams/Meet/Zoom meeting in a browser).
- Optionally mix in your microphone, or use microphone-only capture.
- Transcribe audio in short segments with `whisper-large-v3-turbo`.
- Show a rolling transcript.
- Generate automatic private response suggestions.
- Ask private questions against the transcript.
- Generate a meeting recap with decisions, action items and open questions.
- Use a prefilled professional profile based on your resume; edit it with current project notes so suggestions are tailored to your experience.
- Keeps the Groq key on the server; it is never sent to the browser.

## Important audio-capture limitations

This is a web app, not a native desktop app.

- The user must explicitly start sharing audio. The app cannot silently listen to the computer.
- In Chrome/Edge, choose the meeting browser tab and enable **Share tab audio** in the browser's share dialog.
- Browser/OS support differs. Some browsers do not expose system audio, and sharing a whole screen/window may not include audio.
- This web version cannot reliably capture every desktop app's audio (for example, a native Teams/Zoom app). A desktop companion would be needed for dependable system-wide capture.
- If you enable the microphone while sharing tab audio, the app mixes both audio sources. This can cause echo if your meeting audio is also audible through speakers. Headphones are recommended.
- Transcription is chunked and not word-perfect real-time. Expect a short delay; speaker diarization is not included in this first version.
- Audio segments are sent to Groq for transcription. The app does not store audio recordings or transcript history in a database. Transcript/chat state exists in the open browser tab and is lost when you clear/close it.
- Use this only when meeting participants and your employer's policies permit AI transcription/assistance. Inform participants and obtain required consent.

## 1. Run locally

Requirements: Node.js 20.9+ and npm.

```bash
npm install
cp .env.example .env.local
```

Edit `.env.local` and add your Groq API key:

```env
APP_PASSWORD=choose_a_long_random_password
GROQ_API_KEY=gsk_your_real_key
GROQ_CHAT_MODEL=llama-3.3-70b-versatile
GROQ_TRANSCRIPTION_MODEL=whisper-large-v3-turbo
```

Then run:

```bash
npm run dev
```

Open http://localhost:3000.

## 2. Push to GitHub

1. Extract this ZIP.
2. Create a new empty **private** GitHub repository (the source contains your resume-derived profile).
3. Open a terminal in the extracted `groq-meeting-copilot` folder.
4. Run:

```bash
git init
git add .
git commit -m "Initial Groq meeting copilot"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Do **not** commit `.env.local`. It is ignored by `.gitignore`.

## 3. Deploy to Vercel

1. Sign in at https://vercel.com and choose **Add New → Project**.
2. Import your GitHub repository.
3. Framework should be detected as Next.js.
4. In Project Settings → Environment Variables, add:
   - `APP_PASSWORD` = a long, unique password you choose (required)
   - `GROQ_API_KEY` = your actual Groq key
   - `GROQ_CHAT_MODEL` = `llama-3.3-70b-versatile` (optional)
   - `GROQ_TRANSCRIPTION_MODEL` = `whisper-large-v3-turbo` (optional)
5. Deploy.
6. Open the deployed site in Chrome or Edge. Sign in with your APP_PASSWORD, then allow microphone/screen-share permissions when prompted.
7. Use **Sign out** in the top-right corner to stop audio capture and return to the login page. Unsaved meeting notes are cleared; your saved profile remains in this browser.

For environment-variable changes, redeploy the project.

## 4. Browser support and testing

Recommended: latest Google Chrome or Microsoft Edge on desktop.

Test in this order:
1. Start with **Microphone only** and say a few sentences.
2. Confirm text appears in the transcript.
3. Ask a question in the private assistant.
4. End the session and test **Meeting tab audio**.
5. In the share dialog, select the meeting tab and check **Share tab audio**.

The browser may require HTTPS for media capture; Vercel deployments use HTTPS. `localhost` is also treated as a secure development origin.

## Security notes

The dashboard and AI endpoints require a valid signed session. The resume-derived default profile is only rendered for signed-in users, but is still part of the source repository, so keep the repository private. Browser-local profile edits are not encrypted. The app includes a password gate. Set `APP_PASSWORD` in Vercel and keep the project private to people you trust. The signed session cookie is HTTP-only, secure in production, and expires after 12 hours (verified by the server). Existing users of the original version will need to sign in again. Signing out clears this browser’s session cookie; it does not revoke independently copied tokens. This is a lightweight personal-use gate, not enterprise identity management or a substitute for rate limiting. If you expect public traffic, add proper authentication, per-user quotas, and rate limiting before sharing the URL.

## Professional profile context

The app includes a professional profile prefilled from the supplied resume. Open **My professional profile → Edit profile** to update it with current work, project status, priorities, and accomplishments. Save changes in the browser. The profile is stored locally in that browser and included in each assistant request; it is not uploaded to a database. Avoid adding confidential employer or customer information unless your organization permits sending it to Groq.

## API routes

- `POST /api/transcribe` — accepts multipart field `audio` and forwards it to Groq speech-to-text.
- `POST /api/assistant` — accepts `mode: suggest | chat | summary`, transcript, and optional question/history.

## Model configuration

Default chat model: `llama-3.3-70b-versatile`.

Default transcription model: `whisper-large-v3-turbo`.

Model availability can vary by Groq account and may change. If a model is unavailable for your account, set the corresponding environment variable to a model currently available in your Groq console.

## Next improvements

- Native desktop audio capture for all applications.
- Speaker labels/diarization.
- Persistent meeting history with authentication and a database.
- User-specific technical context / uploaded project documentation.
- Better low-latency streaming transcription and duplicate reconciliation.
- Rate limiting and authentication before making the app public.
