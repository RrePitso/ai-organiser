# AI Organiser

**Live app:** https://ai-organiser-three.vercel.app (installable on Android Chrome: menu → Install app)

I built this for The Innoverse's Junior Developer mini project. You give it messy notes (typed, a voice note, or a photo of handwriting) and it turns them into tasks. It only gives a task an owner or due date when the note says so, and it asks me when it is unsure.

## What it does

- **Capture:** type a note, record a voice note, or add a photo. Gemini transcribes it and I check the text before saving.
- **Organise:** an AI agent reads the note and adds or updates tasks, with owner, due date, priority and done status where the note gives them. It also writes a short summary.
- **Ask, never guess:** if a task has no clear owner, or the timing is vague, it asks me: Me, someone else, or nobody yet. It remembers my answers.
- **One place for everything:** **Today** (open tasks, most urgent first), **Board** (Needs an owner, Ready, Doing, Done) and **Inbox** (every agent action, to confirm or undo).
- **Polish (optional):** proofreads a note without changing its meaning. I accept or reject the suggestion.
- Every claimed owner or date shows the exact words it came from, labelled "claimed by agent" or "confirmed by you".

## Try it

1. Open the live app.
2. Paste a note from [`samples/`](samples/) into Capture, press Save note, then Organise.
3. Compare the result with [`samples/EXPECTED.md`](samples/EXPECTED.md).

Notes and tasks stay in my browser (IndexedDB). When you press Organise, Polish or add a voice note or photo, the text or file is sent to the free tier of Gemini, which may use it to improve Google's products. Use non-sensitive text.

## Run it locally

You need Node.js 20.9 or later and a free Gemini API key.

```bash
npm ci
```

Create `.env.local` in the project root:

```dotenv
GEMINI_API_KEY=your_gemini_api_key

# Optional, defaults to gemini-3.5-flash-lite
GEMINI_MODEL=gemini-3.5-flash-lite

# Optional fallback for transcription
CLOUDFLARE_ACCOUNT_ID=your_cloudflare_account_id
CLOUDFLARE_API_TOKEN=your_cloudflare_api_token
```

```bash
npm run dev
```

Open http://localhost:3000. There are no secrets in this repository: `.env*` files are git-ignored and the live app's keys are Vercel environment variables.

## How it works

```text
Capture -> note saved in IndexedDB
Organise -> browser sends the note to /api/agent
/api/agent -> Gemini chooses a tool (list_tasks, add_task, update_task, search_notes, ask_user)
Browser -> checks the claim, runs the tool on IndexedDB, sends the result back
Inbox -> I confirm or undo each action
```

The server keeps no state. It only asks Gemini what to do next, and my phone runs the tools on my own data. `ask_user` simply pauses the loop until I answer.

**Reference dates.** The code, not the model, decides what "tomorrow" and "Friday" mean. A date written in the note's first lines (for example "Sprint planning - 8 Dec") wins; otherwise the day the note was saved is used.

**Evidence.** To claim an owner or due date, the agent must quote the words from the note. The code checks that the quote really is in the note and rejects the claim if not.

## Decisions I made and why

- **Notes stay on the device (IndexedDB, no login).** It keeps the project simple and private. The cost is no sync between devices.
- **An agent with tools, not one big prompt.** It can see existing tasks, spot duplicates and update tasks, and it can stop to ask me.
- **Owner and due date only with evidence.** The brief says unclear owners are the hard case, so the agent has to quote the note, and code verifies the quote.
- **Checks in code, not in the prompt.** When prompt rules failed (see below), I moved the date and owner checks into code.
- **Review before saving.** Voice and photo transcripts are shown to me first, so a misheard name does not become a wrong owner.
- **Gemini free tier with a Cloudflare fallback.** The fallback keeps transcription working if Gemini is busy, but its voice quality is weak.
- **Polish is optional and guarded.** It never runs by itself. If a suggestion changes any number or `[mark]`, it is discarded.
- **Board with a "Needs an owner" column.** It makes unclear notes visible instead of hiding them. Cards move with buttons, because dragging is unreliable on phones.

## How I used AI

- **To build it:** Claude was my development partner. It wrote most of the code from the design decisions above. GitHub Copilot drafted the first README, which I rewrote. I used AI image generators to make test photos of handwritten notes.
- **In the product:** Gemini transcribes, proofreads and runs the agent. Cloudflare Workers AI is the fallback.
- **How I checked its work:** I tested every change on the live app on my phone, read the Agent steps panel (it shows every tool call), ran three sample notes with expected results, asked a friend to try it, and kept a log of 14 mistakes in [`AI_LOG.md`](AI_LOG.md).

## One place the AI got it wrong

The AI told the agent in its prompt to ask me about owners and to use the note's date. In testing, "Sipho: follow up with the sponsor" kept no owner, and re-running the same note gave a different reference date each time (2026-12-22, then 2026-10-14). The Agent steps panel showed the agent never updated the existing task and was choosing its own reference date.

What I did: I stopped trusting the prompt. The code now works out the reference date from the note's heading, and after the agent finishes it lists open tasks with no owner and sends them back once, to either claim the owner with exact evidence or ask me. On the live app Sipho's owner was then filled in. Later the evidence check also caught the agent quoting a phrase from a different note to claim me as an owner.

## Testing

I ran three sets of notes ([`samples/`](samples/), results in [`EXPECTED.md`](samples/EXPECTED.md)):

1. **Clear owners and dates:** passed.
2. **Messy voice transcript:** 4 of 5 correct. "might be end of month" wrongly became a firm due date.
3. **No owners or dates:** passed. It asked about each owner and invented nothing.

A friend also tried the live app. He found that a second photo's text is added below the first and is hidden in the small text box unless you scroll inside it. I reproduced it and have not fixed it yet. He also reported that Polish crashed after two photos, but I could not reproduce that: Polish ran normally with two photos in the same note.

## What I would improve

1. **Voice fallback.** Cloudflare transcribed my voice note badly. I would improve it, or warn when it is used for voice.
2. **Tasks from different notes get merged.** Tasks are matched by title, so a new "update the budget" overwrote the date of an older one. A proper fix would match by meaning and ask me.
3. **Hedged dates slip through.** "might be end of month" became 2026-12-31. I would reject dates whose evidence contains hedging words in code.
4. **Heading dates assume the year the note was saved.** "12 Jan" saved in December would be read as the wrong year.
5. **One reference date per note.** Two photos with different dates share the first one.
6. **No fallback model for the agent or Polish.** If Gemini's free quota runs out they stop.
7. **Data stays on one device.** No sync or backup.
8. **Tests are manual.** I would add automated tests for the date and owner checks.
9. **Undo is simple.** It restores a task to how it was before that action, so it can overwrite later edits.
10. **Empty updates show in the Inbox.**
11. **Style matching is basic.** Polish learns from my last three notes only.
12. **Public API routes.** They have no authentication or rate limits, so anyone with the link can use my free quota.
13. **Second photo's text is hidden.** When two photos are added to one note, the second one's text goes under the first inside a small box, with no sign that it was added. Scrolling inside the box shows it, and both texts are saved.

Ideas I did not build: asking questions about past notes (the agent has a search tool but there is no screen for it), a daily plan, and an Android share button.

## Project structure

```text
app/api/agent/route.ts       Gemini task agent
app/api/polish/route.ts      proofreading
app/api/transcribe/route.ts  voice and photo transcription
app/Organiser.tsx            capture, tabs, recording, polish
app/AgentPanel.tsx           Organise button, questions, agent steps
app/Views.tsx                Today, Board, Inbox
lib/agent.ts                 agent loop, evidence checks, date logic
lib/db.ts                    Dexie database and types
samples/                     three sample notes and expected results
AI_LOG.md                    mistakes found while building
```

Built with Next.js 16, React 19, TypeScript, Dexie and `@google/genai`, deployed on Vercel.