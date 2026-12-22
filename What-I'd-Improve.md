## What I would improve

1. **Voice fallback.** The Cloudflare fallback transcribed my voice note badly. I would improve it, or show a clear warning when it is used for voice.
2. **Tasks from different notes get merged.** The agent matches tasks by title, so a new note's "update the budget" overwrote the date of an older task with the same name. Undo can restore it, but a proper fix would match tasks by meaning and ask me when two notes could refer to the same task.
3. **Hedged dates slip through.** In my messy voice sample, "might be end of month" became a firm due date of 2026-12-31. I would add a code check that rejects dates whose evidence contains hedging words, instead of relying on the prompt.
4. **Dates in a heading assume the year the note was saved.** A note headed "12 Jan" saved in December would be read as the wrong year.
5. **No fallback model for the agent or Polish.** Both use Gemini only, so if the free quota runs out they stop working.
6. **Data stays on one device.** Notes and tasks live in the browser, so they do not sync between my phone and laptop.
7. **Tests are manual.** I ran three sample notes by hand and recorded the results. I would add automated tests for the date and owner checks.
8. **Undo is simple.** It restores a task to how it was before that action, so it can overwrite later edits.
9. **Board uses buttons, not drag and drop.** Dragging is unreliable on phones.
10. **Style matching is basic.** Polish learns from my last three notes, not a full profile.
11. **Public API routes.** Anyone with the link can use my free Gemini quota. I would add rate limiting.
