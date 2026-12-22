# Sample notes and what I expect

How to test: open the live app, go to Capture, paste the sample, press Save note, then Organise.

I tested all three on 22 December 2026. I forgot to change the note date field, so all three were saved with note date 2026-12-22. That only matters for samples 2 and 3, because sample 1 has a date in its heading.

## 1. Clear owners and dates
Expected reference date: 2026-12-08, taken from the heading.
- Login page: Naledi, due 2026-12-15
- Review pull request: Pieter, due 2026-12-09
- Send test report: Zanele, due 2026-12-11
- Book the demo room: Tebogo, done
- Fix payment bug: Pieter, due 2026-12-18, high priority
- No questions asked.
- Result: PASS. All five tasks matched, the reference date was 2026-12-08, the payment bug got a star, the demo room was marked done and the agent asked no questions. The tasks show as overdue now only because today is after those dates.

## 2. Messy voice transcript
Saved on 2026-12-22 (a Tuesday), so "tomorrow" should be 2026-12-23 and "Friday" 2026-12-25.
- Quotes for the Soweto client: owner unclear, so it should ask me
- Call the supplier: Me, due 2026-12-23
- Fix the website contact form: no owner, so it should ask me
- Invoice: Thandi, due date vague ("might be end of month"), so no date or it should ask
- Team lunch: no owner, so it should ask me
- Result: PARTIAL, 4 of 5 correct.
  - Correct: it did not guess the owner of the quotes (I was asked), it claimed "Me" for the supplier call with a due date of 2026-12-23, it asked about the contact form and the lunch, and it gave Thandi the invoice. The lunch got a due date of 2026-12-25.
  - Wrong: the invoice was given a firm due date of 2026-12-31 from "might be end of month". That is a hedged guess, so it should have been left blank or asked about.

## 3. No owners or dates
Saved on 2026-12-22.
- Five tasks, no owner and no due date
- It should ask for each owner and invent nothing
- It should not ask about dates, since the note has no timing
- Result: PASS. It made five tasks and asked about each owner. I answered Me for the poster and Nobody yet for the rest. It invented no dates and asked no date questions. In the steps, the agent first asked about a task id that does not exist; the code returned "No such task" and the agent retried with the right id.
