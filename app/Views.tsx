"use client";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type AgentAction, type Task } from "../lib/db";

const todayStr = () => new Date().toLocaleDateString("en-CA");
const save = (t: Task) => db.tasks.put(t);
const remove = (t: Task) => confirm(`Delete "${t.title}"?`) && db.tasks.delete(t.id);
const by = (s: "claimed" | "confirmed") => (s === "claimed" ? "claimed by agent" : "confirmed by you");

function urgency(t: Task) {
  const today = todayStr();
  let s = 0;
  if (t.due) {
    const days = (+new Date(t.due.date) - +new Date(today)) / 864e5;
    s = days < 0 ? 100 : days === 0 ? 80 : 70 - Math.min(60, days);
  }
  return s + (t.priority === "high" ? 15 : t.priority === "low" ? -10 : 0);
}
const ranked = (list: Task[]) => [...list].sort((a, b) => urgency(b) - urgency(a));

function Card({ t, children }: { t: Task; children?: React.ReactNode }) {
  const overdue = !t.done && t.due && t.due.date < todayStr();
  return (
    <div style={{ border: "1px solid #bbb", borderRadius: 8, padding: 8, marginBottom: 8 }}>
      <b>{t.priority === "high" ? "⭐ " : ""}{t.title}</b>
      <br />
      <small>
        👤 {t.owner ? `${t.owner.name} (${by(t.owner.source)})` : "no owner"}
        {t.owner?.evidence && <i> “{t.owner.evidence}”</i>}
        <br />
        📅 {t.due ? `${t.due.date} (${by(t.due.source)})` : "no date"}
        {overdue && <b style={{ color: "crimson" }}> OVERDUE</b>}
      </small>
      <div>{children} <button onClick={() => remove(t)}>🗑</button></div>
    </div>
  );
}

function OwnerForm({ t }: { t: Task }) {
  const [name, setName] = useState("");
  const set = (n: string) => save({ ...t, nobodyYet: false, owner: { name: n, source: "confirmed" } });
  return (
    <>
      <button onClick={() => set("Me")}>Me</button>{" "}
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Someone else" size={10} />{" "}
      <button disabled={!name.trim()} onClick={() => set(name.trim())}>Set</button>
    </>
  );
}

export function Today() {
  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.done).toArray()) ?? [];
  return (
    <section>
      <h2>Today: most urgent first</h2>
      {!tasks.length && <p>Nothing open. Press Organise on a note.</p>}
      {ranked(tasks).map((t) => (
        <Card key={t.id} t={t}>
          <button onClick={() => save({ ...t, done: true, doing: false })}>Done ✓</button>
        </Card>
      ))}
    </section>
  );
}

export function Board() {
  const tasks = useLiveQuery(() => db.tasks.toArray()) ?? [];
  const open = tasks.filter((t) => !t.done);
  const cols = [
    { title: "❓ Needs an owner", items: open.filter((t) => !t.owner) },
    { title: "📋 Ready", items: open.filter((t) => t.owner && !t.doing) },
    { title: "🔨 Doing", items: open.filter((t) => t.owner && t.doing) },
    { title: "✅ Done", items: tasks.filter((t) => t.done) },
  ];
  return (
    <section>
      <h2>Board</h2>
      <div style={{ display: "flex", gap: 12, overflowX: "auto" }}>
        {cols.map((c, i) => (
          <div key={c.title} style={{ minWidth: 250, flex: 1 }}>
            <h3>{c.title} ({c.items.length})</h3>
            {ranked(c.items).map((t) => (
              <Card key={t.id} t={t}>
                {i === 0 && <OwnerForm t={t} />}
                {i === 1 && <button onClick={() => save({ ...t, doing: true })}>Start →</button>}
                {i === 2 && (
                  <>
                    <button onClick={() => save({ ...t, doing: false })}>← Back</button>{" "}
                    <button onClick={() => save({ ...t, done: true, doing: false })}>Done ✓</button>
                  </>
                )}
                {i === 3 && <button onClick={() => save({ ...t, done: false })}>Reopen</button>}
              </Card>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export function Inbox() {
  const actions = useLiveQuery(() => db.actions.where("status").equals("pending").toArray()) ?? [];
  const confirmIt = async (a: AgentAction) => {
    const t = await db.tasks.get(a.taskId);
    if (t)
      await save({
        ...t,
        owner: t.owner && { ...t.owner, source: "confirmed" as const },
        due: t.due && { ...t.due, source: "confirmed" as const },
      });
    await db.actions.update(a.id, { status: "confirmed" });
  };
  const undo = async (a: AgentAction) => {
    if (a.before) await db.tasks.put(a.before);
    else await db.tasks.delete(a.taskId);
    await db.actions.update(a.id, { status: "undone" });
  };
  const list = [...actions].sort((a, b) => b.at - a.at);
  return (
    <section>
      <h2>Inbox: agent actions to check</h2>
      {!list.length && <p>Nothing waiting.</p>}
      {!!list.length && <button onClick={() => list.forEach(confirmIt)}>Confirm all</button>}
      {list.map((a) => (
        <div key={a.id} style={{ border: "1px solid #bbb", borderRadius: 8, padding: 8, margin: "8px 0" }}>
          {a.tool === "add_task" ? "Added" : "Updated"} <b>{a.after.title}</b>
          <br />
          <small>
            👤 {a.after.owner ? `${a.after.owner.name} (${by(a.after.owner.source)})` : "no owner"} · 📅{" "}
            {a.after.due ? `${a.after.due.date} (${by(a.after.due.source)})` : "no date"}
          </small>
          <div>
            <button onClick={() => confirmIt(a)}>Confirm</button> <button onClick={() => undo(a)}>Undo</button>
          </div>
        </div>
      ))}
    </section>
  );
}