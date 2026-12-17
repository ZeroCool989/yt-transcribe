"use client";

import { useRef, useState } from "react";
import { useTranscribe } from "./TranscribeProvider";

export function TranscribePanel() {
  const { start, busy, status, label, lines, error } = useTranscribe();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");

  function onSubmitFile(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    start(fd, file.name);
  }

  function onSubmitUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) return;
    const fd = new FormData();
    fd.append("url", trimmed);
    start(fd, trimmed);
    setUrl("");
  }

  // Only mirror the live log here while the panel's own job is active; the
  // global status bar carries progress everywhere else as you browse.
  const showInlineLog = status === "running" || lines.length > 0 || error;

  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900/40 p-5">
      <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-neutral-500">
        New transcript
      </h2>

      <div className="grid gap-5 md:grid-cols-2">
        <form onSubmit={onSubmitFile} className="space-y-3">
          <label className="block text-xs text-neutral-400">Upload an audio/video file</label>
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,video/*,.m4a,.mp3,.mp4,.webm,.wav,.opus"
            disabled={busy}
            className="block w-full text-sm text-neutral-400 file:mr-3 file:rounded-md file:border-0 file:bg-neutral-800 file:px-3 file:py-1.5 file:text-sm file:text-neutral-100 hover:file:bg-neutral-700 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
          >
            Transcribe file
          </button>
        </form>

        <form onSubmit={onSubmitUrl} className="space-y-3">
          <label className="block text-xs text-neutral-400">…or a YouTube URL / video id</label>
          <input
            type="text"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={busy}
            placeholder="https://www.youtube.com/watch?v=…"
            className="block w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-1.5 text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm font-medium text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50"
          >
            Transcribe URL
          </button>
        </form>
      </div>

      {busy && (
        <p className="mt-4 text-xs text-neutral-500">
          Transcribing {label} — you can open any transcript or browse around; this keeps
          running and you&apos;ll be notified when it&apos;s done.
        </p>
      )}

      {showInlineLog && lines.length > 0 && (
        <div className="mt-5 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-neutral-500">
            {lines.join("\n")}
          </pre>
        </div>
      )}
    </section>
  );
}
