"use client";
import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, type Note } from "../lib/db";

const today = () => new Date().toLocaleDateString("en-CA"); // local YYYY-MM-DD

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

export default function Home() {
  const [text, setText] = useState("");
  const [kind, setKind] = useState<Note["kind"]>("text");
  const [noteDate, setNoteDate] = useState(today);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const notes = useLiveQuery(() => db.notes.orderBy("createdAt").reverse().toArray());

  async function transcribe(file: File, from: Note["kind"]) {
    setBusy(true);
    setError("");
    setSource("");
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/transcribe", {
        method: "POST",
        body,
        signal: AbortSignal.timeout(60_000),
      });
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

  async function save() {
    await db.notes.add({
      id: crypto.randomUUID(),
      kind,
      text: text.trim(),
      noteDate,
      createdAt: Date.now(),
    });
    setText("");
    setKind("text");
    setSource("");
    setNoteDate(today());
  }

  return (
    <main style={{ maxWidth: 600, margin: "auto", display: "grid", gap: 12 }}>
      <h1>AI Organiser</h1>
      <textarea
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Type a note, record, or add a photo. Check it before saving."
      />
      <button onClick={toggleRecording} disabled={busy}>
        {recording ? "Stop recording" : "Record voice note"}
      </button>
      <label>
        Take photo <input type="file" accept="image/*" capture="environment" onChange={onPhoto} disabled={busy} />
      </label>
      <label>
        Choose photo <input type="file" accept="image/*" onChange={onPhoto} disabled={busy} />
      </label>
      <label>
        Note date <input type="date" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
      </label>
      {busy && <p>Transcribing…</p>}
      {source && <p><small>Transcribed by {source}. Check it before saving.</small></p>}
      {error && <p role="alert" style={{ color: "crimson" }}>{error}</p>}
      <button onClick={save} disabled={busy || recording || !text.trim() || !noteDate}>
        Save note
      </button>
      {notes?.map((n) => (
        <article key={n.id}>
          <small>{n.noteDate} · {n.kind}</small>
          <p style={{ whiteSpace: "pre-wrap" }}>{n.text}</p>
        </article>
      ))}
    </main>
  );
}
