import { db, type Note, type Task } from "./db";

export type Question = { field: "owner" | "due"; question: string; title: string };
export type Ask = (q: Question) => Promise<string>; // "" means nobody / no date

type Args = Record<string, any>;

const clean = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
// ignores punctuation and case, so "Sipho: follow up" matches "sipho follow up"
const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u00c0-\u024f]+/g, " ").trim();
const inNote = (note: Note, evidence?: string) =>
  !!evidence && loose(note.text).includes(loose(evidence));

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";

// The date written in the note's first lines wins, otherwise the day it was saved
function referenceDate(note: Note) {
  const head = note.text.toLowerCase().split("\n").slice(0, 3).join(" ");
  const dayFirst = head.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS})[a-z]*`));
  const monthFirst = head.match(new RegExp(`\\b(${MONTHS})[a-z]*\\.?\\s+(\\d{1,2})\\b`));
  const day = dayFirst ? dayFirst[1] : monthFirst?.[2];
  const month = dayFirst ? dayFirst[2] : monthFirst?.[1];
  if (day && month) {
    const mm = String(MONTHS.split("|").indexOf(month) + 1).padStart(2, "0");
    const iso = `${note.noteDate.slice(0, 4)}-${mm}-${day.padStart(2, "0")}`;
    if (!isNaN(+new Date(iso + "T12:00")) && new Date(iso + "T12:00").getDate() === +day)
      return { iso, from: "the note's heading" };
  }
  return { iso: note.noteDate, from: "the day it was saved" };
}

function checkClaims(note: Note, a: Args) {
  if (a.owner) {
    const ev = loose(a.ownerEvidence || "");
    const named = a.owner === "Me" ? /\b(i|we|me|my)\b/.test(ev) : ev.includes(loose(a.owner));
    if (!inNote(note, a.ownerEvidence) || !named)
      return "Owner rejected: ownerEvidence must be copied exactly from the note and show who owns it. Retry with the exact text, or leave the owner empty and ask_user.";
  }
  if (a.due && (!/^\d{4}-\d{2}-\d{2}$/.test(a.due) || !inNote(note, a.dueEvidence)))
    return "Due date rejected: use YYYY-MM-DD and copy dueEvidence exactly from the note.";
}

async function write(note: Note, a: Args, before?: Task) {
  const t: Task = before
    ? { ...before, noteIds: [...new Set([...before.noteIds, note.id])] }
    : { id: crypto.randomUUID(), title: a.title, noteIds: [note.id], priority: "normal", done: false };
  if (a.title) t.title = a.title;
  if (a.priority) t.priority = a.priority;
  if (typeof a.done === "boolean") t.done = a.done;
  if (a.owner && t.owner?.source !== "confirmed")
    t.owner = { name: a.owner, source: "claimed", evidence: a.ownerEvidence };
  if (a.due && t.due?.source !== "confirmed")
    t.due = { date: a.due, source: "claimed", evidence: a.dueEvidence };
  await db.tasks.put(t);
  await db.actions.add({
    id: crypto.randomUUID(), taskId: t.id, tool: before ? "update_task" : "add_task",
    before, after: t, status: "pending", at: Date.now(),
  });
  return { id: t.id };
}

async function askUser(a: Args, ask: Ask) {
  const t = await db.tasks.get(a.taskId);
  if (!t) return { error: "No such task" };
  const field: "owner" | "due" = a.field === "due" ? "due" : "owner";
  if (field === "owner" ? t.owner || t.nobodyYet : t.due) return { result: "Already known" };

  const key = `${field}:${clean(t.title)}`;
  let answer = (await db.answers.get(key))?.answer;
  if (answer === undefined) {
    answer = await ask({ field, question: a.question, title: t.title });
    await db.answers.put({ id: key, question: a.question, answer });
  }
  if (field === "owner") {
    if (answer) t.owner = { name: answer, source: "confirmed" };
    else t.nobodyYet = true;
  } else if (answer) t.due = { date: answer, source: "confirmed" };
  await db.tasks.put(t);
  return { answer: answer || "none" };
}

async function runTool(name: string, a: Args, note: Note, ask: Ask) {
  if (name === "list_tasks") return { tasks: await db.tasks.toArray() };
  if (name === "search_notes") {
    const q = clean(a.query || "");
    const found = await db.notes.filter((n) => clean(n.text).includes(q)).limit(5).toArray();
    return { notes: found.map((n) => ({ date: n.noteDate, text: n.text.slice(0, 500) })) };
  }
  if (name === "ask_user") return askUser(a, ask);
  if (name === "add_task" || name === "update_task") {
    const error = checkClaims(note, a);
    if (error) return { error };
    let before = name === "update_task" ? await db.tasks.get(a.id) : undefined;
    if (name === "update_task" && !before) return { error: "No such task" };
    if (name === "add_task")
      before = await db.tasks.filter((t) => clean(t.title) === clean(a.title || "")).first();
    return write(note, a, before);
  }
  return { error: "Unknown tool" };
}

export async function runAgent(note: Note, ask: Ask) {
  const ref = referenceDate(note);
  const day = new Date(ref.iso + "T12:00").toLocaleDateString("en-GB", { weekday: "long" });
  const contents: any[] = [
    {
      role: "user",
      parts: [{
        text: `Reference date: ${day} ${ref.iso} (taken from ${ref.from}). Saved on: ${note.noteDate}\n<note>\n${note.text}\n</note>`,
      }],
    },
  ];
  const trace: string[] = [`reference date ${ref.iso} from ${ref.from}`];
  let nudged = false;

  try {
    for (let turn = 0; turn < 14; turn++) {
      const res = await fetch("/api/agent", { method: "POST", body: JSON.stringify({ contents }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      contents.push(json.content);

      if (!json.calls.length) {
        // Check pass: every open task from this note needs an owner, or a question to the user
        const missing = await db.tasks
          .filter((t) => t.noteIds.includes(note.id) && !t.owner && !t.nobodyYet && !t.done)
          .toArray();
        if (missing.length && !nudged) {
          nudged = true;
          trace.push(`check: ${missing.length} task(s) without owner, sent back to the agent`);
          contents.push({
            role: "user",
            parts: [{
              text:
                `These tasks from this note still have no owner:\n` +
                missing.map((t) => `- ${t.id}: ${t.title}`).join("\n") +
                `\nFor each one: if the note clearly says who owns it, call update_task with owner and ` +
                `ownerEvidence copied exactly from the note. Otherwise call ask_user with field "owner". ` +
                `Do not guess. Then finish with your summary.`,
            }],
          });
          continue;
        }
        const summary = (json.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
        await db.notes.update(note.id, { summary });
        return;
      }
      const parts = [];
      for (const c of json.calls) {
        const response = await runTool(c.name, c.args ?? {}, note, ask);
        trace.push(`${c.name}(${JSON.stringify(c.args ?? {}).slice(0, 300)}) → ${JSON.stringify(response).slice(0, 200)}`);
        parts.push({ functionResponse: { id: c.id, name: c.name, response } });
      }
      contents.push({ role: "user", parts });
    }
    throw new Error("Agent took too many steps");
  } finally {
    await db.notes.update(note.id, { trace });
  }
}