# AI mistakes log

## 1. No time limit on transcription (21/12/2026)
- **What went wrong:** The AI's first code had no time limit on the request.
- **How I noticed:** After my first image upload it showed "Transcribing…" for over a minute, then "Gemini request failed. Try again in a minute."
- **Fix:** Added time limits, clearer error messages and a Cloudflare fallback.

## 2. Poor progress feedback (21/12/2026)
- **What went wrong:** The progress message was away from the record button.
- **How I noticed:** After recording, the buttons greyed out and I couldn't tell what was happening.
- **Fix:** Added a status message and seconds counter under the button.

## 3. Crossed-out text read as normal text (21/12/2026)
- **What went wrong:** A crossed-out phone number was transcribed as a valid number.
- **How I noticed:** Comparing the transcript with the image.
- **Fix:** Told the model to mark crossed-out text, and I review every transcript before saving.

## 4. Page crashed during server rendering (21/12/2026)
- **What went wrong:** The AI's page was rendered on the server even though its data lives only in the browser, and StackBlitz's dev server returned a 500 error.
- **How I noticed:** After adding the agent code, the preview failed and the terminal showed "Cannot read properties of undefined (reading 'on')".
- **Fix:** Rendered the app in the browser only, using a dynamic import with `ssr: false`. The exact cause of the error wasn't confirmed.

## 5. Fallback voice transcription was unusable (21/12/2026)
- **What went wrong:** Cloudflare Whisper returned text that barely matched what I said.
- **How I noticed:** Reading the transcript before saving, then typing the note myself.
- **Fix:** Added language and silence-filter settings (still to be tested).

## 6. Duplicate task and vague date (21/12/2026)
- **What went wrong:** The agent added the same task twice and treated "the 3rd or so" as a firm date.
- **How I noticed:** Checking the task list under my voice note.
- **Fix:** Added a duplicate check in code and a rule to ask about vague dates (still to be tested).

## 7. Inconsistent reference date and ignored existing tasks (22/12/2026)
- **What went wrong:** On re-runs the agent used a different reference date each time, and left Sipho's owner empty on an existing task.
- **How I noticed:** The Agent steps panel showed no update_task call, and the summary gave 2026-12-22 instead of 2026-10-14.
- **Fix:** Moved reference-date detection into code and added a rule to update existing tasks (still to be tested).

## 8. Agent asked about dates the note never mentioned (22/12/2026)
- **What went wrong:** The agent asked when "send the agenda" was due, though the note said nothing about timing.
- **How I noticed:** An unexpected question box appeared while testing the team meeting note.
- **Fix:** Changed the rule so it asks about dates only when the note hints at vague timing (still to be tested).

## 9. Board layout hid the Inbox tab (22/12/2026)
- **What went wrong:** The AI's board layout made the page wider than my phone screen, so the Inbox tab was off-screen.
- **How I noticed:** Testing the Board tab on my phone, where only three of the four tabs were visible.
- **Fix:** Constrained the page grid width so only the board scrolls sideways (still to be tested).

## 10. Tasks from different notes were merged (22/12/2026)
- **What went wrong:** A new note's "update the budget" overwrote the date of an older task with the same title.
- **How I noticed:** The budget task's due date changed from 2026-10-16 to 2026-12-25 after organising a test note.
- **Fix:** Not fixed. The Inbox's Undo restores the old version, and I listed it under what I would improve.