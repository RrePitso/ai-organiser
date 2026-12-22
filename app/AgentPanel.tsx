"use client";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Note } from "../lib/db";
import { runAgent, type Question } from "../lib/agent";

type Pending = Question & { reply: (answer: string) => void };

export default function AgentPanel({ note }: { note: Note }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [value, setValue] = useState("");
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.noteIds.includes(note.id)).toArray(), [note.id]);

  async function run() {
    setBusy(true);
    setError("");
    try {
      await runAgent(note, (q) =>
        new Promise((resolve) =>
          setPending({ ...q, reply: (a) => { setPending(null); setValue(""); resolve(a); } })
        )
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Agent failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button onClick={run} disabled={busy}>{busy ? "Agent working…" : "Organise"}</button>
      {error && <p role="alert">{error}</p>}
      {pending && (
        <div style={{ border: "2px solid orange", padding: 8 }}>
          <p><b>{pending.title}</b><br />{pending.question}</p>
          {pending.field === "owner" && <button onClick={() => pending.reply("Me")}>Me</button>}
          <input
            type={pending.field === "due" ? "date" : "text"}
            placeholder="Someone else"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <button disabled={!value.trim()} onClick={() => pending.reply(value.trim())}>Save</button>
          <button onClick={() => pending.reply("")}>{pending.field === "owner" ? "Nobody yet" : "No date"}</button>
        </div>
      )}
      {note.summary && <p><i>{note.summary}</i></p>}
      <ul>
        {tasks?.map((t) => (
          <li key={t.id}>
            {t.done ? "✅ " : ""}{t.priority === "high" ? "⭐ " : ""}{t.title}
            <br />
            <small>
              Owner: {t.owner ? `${t.owner.name} (${t.owner.source})` : t.nobodyYet ? "nobody yet" : "none"} · Due:{" "}
              {t.due ? `${t.due.date} (${t.due.source})` : "none"}
            </small>
          </li>
        ))}
      </ul>
      {!!note.trace?.length && (
        <details>
          <summary>Agent steps ({note.trace.length})</summary>
          <pre style={{ whiteSpace: "pre-wrap", fontSize: 12 }}>{note.trace.join("\n")}</pre>
        </details>
      )}
    </div>
  );
}