import { db, type Note, type Task } from "./db";

export type Question = { field: "owner" | "due"; question: string; title: string };
export type Ask = (q: Question) => Promise<string>; // "" means nobody / no date

type Args = Record<string, any>;

const clean = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
const inNote = (note: Note, evidence?: string) =>
  !!evidence && clean(note.text).includes(clean(evidence));

function checkClaims(note: Note, a: Args) {
  if (a.owner) {
    const ev = clean(a.ownerEvidence || "");
    const named = a.owner === "Me" ? /\b(i|i'll|i'm|me|my)\b/.test(ev) : ev.includes(clean(a.owner));
    if (!inNote(note, a.ownerEvidence) || !named)
      return "Owner rejected: evidence does not show this owner. Leave it empty and ask_user.";
  }
  if (a.due && (!/^\d{4}-\d{2}-\d{2}$/.test(a.due) || !inNote(note, a.dueEvidence)))
    return "Due date rejected: bad format or evidence not in note.";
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
  const day = new Date(note.noteDate + "T12:00").toLocaleDateString("en-GB", { weekday: "long" });
  const contents: any[] = [
    { role: "user", parts: [{ text: `Note date: ${day} ${note.noteDate}\n<note>\n${note.text}\n</note>` }] },
  ];

  for (let turn = 0; turn < 12; turn++) {
    const res = await fetch("/api/agent", { method: "POST", body: JSON.stringify({ contents }) });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error);
    contents.push(json.content);

    if (!json.calls.length) {
      const summary = (json.content?.parts ?? []).map((p: any) => p.text ?? "").join("");
      await db.notes.update(note.id, { summary });
      return;
    }
    const parts = [];
    for (const c of json.calls) {
      const response = await runTool(c.name, c.args ?? {}, note, ask);
      parts.push({ functionResponse: { id: c.id, name: c.name, response } });
    }
    contents.push({ role: "user", parts });
  }
  throw new Error("Agent took too many steps");
}
