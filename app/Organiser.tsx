"use client";
import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Note } from "../lib/db";
import AgentPanel from "./AgentPanel";
import { Board, Inbox, Today } from "./Views";

const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD
const sig = (s: string) => (s.match(/\d+|\[[^\]]*\]/g) ?? []).join("|");

// Shrink photos so uploads stay under Vercel's size limit
async function shrink(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = img.width * scale;
  canvas.height = img.height * scale;
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((ok) => canvas.toBlob((b) => ok(b!), "image/jpeg", 0.85));
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

type Tab = "capture" | "today" | "board" | "inbox";

export default function Home() {
  const [tab, setTab] = useState<Tab>("capture");
  const [text, setText] = useState("");
  const [kind, setKind] = useState<Note["kind"]>("text");
  const [noteDate, setNoteDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [source, setSource] = useState("");
  const [polishing, setPolishing] = useState(false);
  const [useStyle, setUseStyle] = useState(true);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [undoText, setUndoText] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const notes = useLiveQuery(() => db.notes.orderBy("createdAt").reverse().toArray());
  const pending = useLiveQuery(() => db.actions.where("status").equals("pending").count()) ?? 0;

  // Count seconds while recording or transcribing
  useEffect(() => {
    setSeconds(0);
    if (!busy && !recording) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [busy, recording]);

  async function transcribe(file: File, from: Note["kind"]) {
    setBusy(true);
    setError("");
    setSource("");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/transcribe", { method: "POST", body, signal: AbortSignal.timeout(60_000) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setText((t) => (t ? t + "\n" : "") + json.text);
      setKind(from);
      setSource(json.provider);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecording() {
    if (recording) {
      recorder.current?.stop();
      setRecording(false);
      return;
    }
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        transcribe(new File(chunks, "voice", { type: rec.mimeType }), "voice");
      };
      rec.start();
      recorder.current = rec;
      setRecording(true);
    } catch {
      setError("Could not use the microphone. Check the permission.");
    }
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      await transcribe(await shrink(file), "photo");
    } catch {
      setError("Could not read that image.");
    }
  }

  async function polish() {
    setPolishing(true);
    setError("");
    setNotice("");
    setSuggestion(null);
    try {
      const recent = await db.notes.orderBy("createdAt").reverse().limit(3).toArray();
      const owners = (await db.tasks.toArray()).flatMap((t) => (t.owner ? [t.owner.name] : []));
      const res = await fetch("/api/polish", {
        method: "POST",
        body: JSON.stringify({
          text,
          examples: useStyle ? recent.map((n) => n.text.slice(0, 600)) : [],
          names: [...new Set(owners)],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      if (sig(json.text) !== sig(text))
        throw new Error("The suggestion changed numbers, dates or [marks], so it was discarded.");
      if (json.text.trim() === text.trim()) setNotice("No changes needed.");
      else setSuggestion(json.text);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Polish failed");
    } finally {
      setPolishing(false);
    }
  }

  async function save() {
    await db.notes.add({ id: crypto.randomUUID(), kind, text: text.trim(), noteDate, createdAt: Date.now() });
    setText("");
    setKind("text");
    setSource("");
    setSuggestion(null);
    setUndoText("");
    setNotice("");
    setNoteDate(today());
  }

  const tabs: [Tab, string][] = [
    ["capture", "Capture"],
    ["today", "Today"],
    ["board", "Board"],
    ["inbox", `Inbox${pending ? ` (${pending})` : ""}`],
  ];

  return (
    <main style={{ maxWidth: 900, margin: "auto", display: "grid", gap: 12, gridTemplateColumns: "minmax(0, 1fr)"  }}>
      <h1>AI Organiser</h1>
      <nav style={{ display: "flex", gap: 8 }}>
        {tabs.map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)} style={{ fontWeight: tab === key ? "bold" : "normal", flex: 1 }}>
            {label}
          </button>
        ))}
      </nav>

      {tab === "today" && <Today />}
      {tab === "board" && <Board />}
      {tab === "inbox" && <Inbox />}

      {tab === "capture" && (
        <div style={{ maxWidth: 600, display: "grid", gap: 12 }}>
          <textarea
            rows={8}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Type a note, record, or add a photo. Check it before saving."
          />
          <button onClick={toggleRecording} disabled={busy}>
            {busy ? `Transcribing… ${seconds}s` : recording ? `Stop recording (${seconds}s)` : "Record voice note"}
          </button>
          <div role="status">
            {recording && "🔴 Recording. Tap the button to stop."}
            {busy && (seconds < 10 ? "⏳ Sending to the AI…" : "⏳ Still working, this can take up to a minute.")}
            {!busy && source && `✅ Transcribed by ${source}. Check it before saving.`}
            {notice}
          </div>
          {error && <p role="alert" style={{ color: "crimson" }}>{error}</p>}
          <label>
            Take photo <input type="file" accept="image/*" capture="environment" onChange={onPhoto} disabled={busy || recording} />
          </label>
          <label>
            Choose photo <input type="file" accept="image/*" onChange={onPhoto} disabled={busy || recording} />
          </label>
          <label>
            Note date <input type="date" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
          </label>
          <div>
            <button onClick={polish} disabled={polishing || busy || recording || !text.trim()}>
              {polishing ? "Polishing…" : "✨ Polish (optional)"}
            </button>{" "}
            {undoText && (
              <button onClick={() => { setText(undoText); setUndoText(""); }}>Undo polish</button>
            )}
            <br />
            <label>
              <small>
                <input type="checkbox" checked={useStyle} onChange={(e) => setUseStyle(e.target.checked)} /> Match my
                writing (sends my last 3 notes to Gemini)
              </small>
            </label>
          </div>
          {suggestion && (
            <div style={{ border: "2px solid #4a90d9", padding: 8 }}>
              <b>Suggested edit (your text is unchanged until you accept)</b>
              <p style={{ whiteSpace: "pre-wrap" }}>{suggestion}</p>
              <button onClick={() => { setUndoText(text); setText(suggestion); setSuggestion(null); }}>Use this</button>{" "}
              <button onClick={() => setSuggestion(null)}>Keep mine</button>
            </div>
          )}
          <button onClick={save} disabled={busy || recording || !text.trim() || !noteDate}>
            Save note
          </button>
          {notes?.map((n) => (
            <article key={n.id}>
              <small>{n.noteDate} · {n.kind}</small>
              <p style={{ whiteSpace: "pre-wrap" }}>{n.text}</p>
              <AgentPanel note={n} />
            </article>
          ))}
        </div>
      )}
    </main>
  );
}