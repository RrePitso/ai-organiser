# AI Organiser

AI Organiser is a mobile-friendly Next.js app that turns loose notes, voice transcripts, and photos into reviewable tasks. It uses Gemini for transcription, note polishing, and task organisation, while keeping notes and tasks in browser IndexedDB storage.

The app is deliberately review-first:

- Transcripts and photo text are shown to the user before saving.
- The agent can ask for missing owners or vague dates.
- Every agent action is queued for confirmation or undo.
- Claimed owner and due-date information retains the source text and whether it was set by the agent or confirmed by a person.

## Features

### Capture

- Write a text note.
- Record a voice note through `MediaRecorder`.
- Take or upload a photo.
- Set the date associated with the note.
- Use **Polish** to get a proofread suggestion without changing the original text.
- Matching of the author's writing style is optional and can send the most recent three notes to Gemini as style examples.

### Organisation

- Extract one task per action line.
- Identify owners, due dates, priorities, and completed items from the note.
- Detect relative dates such as `tomorrow`, `Friday`, and `next week`.
- Reuse a task with the same normalised title instead of creating an obvious duplicate.
- Ask the user before guessing an owner or an unclear due date.
- Show the agent's tool calls and responses for traceability.

### Task views

- **Today:** open tasks ranked by overdue status, due date, and priority.
- **Board:** tasks grouped into needs-owner, ready, doing, and done columns.
- **Inbox:** pending agent actions that can be confirmed or undone.
- Tasks can be marked done, reopened, started, moved back, or deleted.

### Storage and privacy

- Notes, tasks, answers, and agent actions are stored in the browser using Dexie/IndexedDB.
- Data is not currently synchronised across devices or backed up by the app.
- Gemini and optional Cloudflare credentials are used only by server-side API routes.
- The public API routes do not currently enforce authentication or rate limits.

## Screenshots

![AI Organiser capture and task review](screenshots/Screenshot%20(1).png)

Additional interface captures are available in [`screenshots/`](screenshots/).

## Tech stack

- **Framework:** Next.js 16 App Router
- **UI:** React 19
- **Language:** TypeScript 5
- **AI SDK:** `@google/genai`
- **Browser database:** Dexie 4
- **Voice/photo input:** Browser APIs and `MediaRecorder`
- **Transcription fallback:** Cloudflare AI / Whisper and an image model

## How it works

```text
Capture tab
  -> text, voice transcription, or photo transcription
  -> note saved in IndexedDB
  -> "Organise" sends the note to the agent route

Agent route
  -> Gemini receives a tool-enabled system prompt
  -> agent calls list/update/add task, search, or ask-user tools
  -> browser runs each tool against IndexedDB
  -> actions are queued as pending

Inbox
  -> user confirms or undoes each action
```

The browser-only data layer is required because IndexedDB is not available during server rendering. [`app/page.tsx`](app/page.tsx) dynamically loads the organiser UI with server-side rendering disabled.

### Reference dates

Relative-date handling is normalised in [`lib/agent.ts`](lib/agent.ts), rather than left entirely to the model:

1. The date in the note's first three lines wins when it contains a day and month.
2. Otherwise, the note's saved date is used as the reference date.
3. Gemini receives the exact reference date and must use it consistently.
4. Owner evidence and due-date evidence must be copied from the note.

This keeps heading dates and relative words consistent between agent runs.

### Evidence and confirmation

Tasks distinguish:

- **claimed** information inferred by the agent
- **confirmed** information supplied or accepted by the user

Owners and due dates keep optional evidence copied from the source note. The Inbox can confirm claimed values or restore a task to its previous state.

## Getting started

### Prerequisites

- Node.js 20.9 or later
- npm
- A Google Gemini API key
- Optional: Cloudflare Account ID and API token for transcription fallback

### Install

```bash
npm ci
```

### Configure environment variables

Create `.env.local` in the project root:

```dotenv
GEMINI_API_KEY=your_gemini_api_key

# Optional; defaults to gemini-3.5-flash-lite
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional transcription fallback
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
CLOUDFLARE_API_TOKEN=your_cloudflare_api_token
```

`GEMINI_API_KEY` is required for organisation, polish, and Gemini transcription.

Transcription tries Gemini first. If Gemini fails, it can try Cloudflare for audio or images when the two Cloudflare variables are set.

### Run locally

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Browser microphone and camera access generally require localhost or HTTPS.

### Build and start

```bash
npm run build
npm start
```

## Using the app

1. Open **Capture**.
2. Type a note, record a voice note, or take/upload a photo.
3. Check and edit the transcribed text before saving.
4. Set the note date, if it differs from today.
5. Save the note.
6. Press **Organise** on the note.
7. Answer any owner or due-date prompts.
8. Review extracted tasks in **Today** or **Board**.
9. Open **Inbox** to confirm or undo agent actions.

## API routes

| Route | Purpose |
| --- | --- |
| `POST /api/agent` | Runs Gemini with function declarations for task tools. Limits request bodies to 100 KB and uses a 30-second abort timeout. |
| `POST /api/polish` | Proofreads text, optionally with recent notes and known owner names as style context. |
| `POST /api/transcribe` | Transcribes or reads an uploaded audio/image file. Accepts files up to 4 MB and falls back to Cloudflare. |

The transcribe route accepts only audio and image MIME types.

## Project structure

```text
app/
  api/
    agent/route.ts        # Gemini task-agent tools
    polish/route.ts       # proofreading endpoint
    transcribe/route.ts   # Gemini/Cloudflare transcription
  AgentPanel.tsx          # Organise action and task display
  Organiser.tsx           # capture, tabs, recording, and polish UI
  Views.tsx               # Today, Board, and Inbox views
  layout.tsx
  manifest.ts
  page.tsx                # browser-only app bootstrap
lib/
  agent.ts                # agent loop, evidence checks, date logic
  db.ts                   # Dexie database and TypeScript types
samples/                  # three manual test cases
screenshots/              # interface screenshots
AI_LOG.md                 # mistakes found during development
What-I'd-Improve.md       # known limitations and future work
```

## Manual test cases

Three sample notes and their expected outcomes are included in [`samples/`](samples/):

1. Clear owners and dates
2. A messy voice transcript
3. Notes with no owners or dates

Expected behaviour and the recorded test results are documented in [`samples/EXPECTED.md`](samples/EXPECTED.md).

To run the manual tests:

1. Start the app.
2. Open **Capture**.
3. Paste a sample from [`samples/`](samples/).
4. Set the note date described in `EXPECTED.md`.
5. Save and organise it.
6. Compare the tasks and questions with the expected result.

## Development notes

- Agent and user actions are recorded separately from task data.
- Undo restores the task captured before a single agent action; later edits may be overwritten.
- Tasks are matched by normalised title, so separate notes with the same title can currently be merged.
- Hedged dates and cross-device data synchronisation are not fully solved.
- The public AI routes should have authentication or rate limiting before a production deployment.

The full list of known issues and improvement ideas is in [`What-I'd-Improve.md`](What-I'd-Improve.md). Development mistakes and fixes are recorded in [`AI_LOG.md`](AI_LOG.md).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server with webpack. |
| `npm run build` | Create an optimized production build. |
| `npm start` | Run the production server. |