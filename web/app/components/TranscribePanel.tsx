"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Status = "idle" | "running" | "done" | "error";

export function TranscribePanel() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const busy = status === "running";

  function pushLine(msg: string) {
    setLines((prev) => [...prev, msg]);
  }

  async function run(body: FormData) {
    setStatus("running");
    setLines([]);
    setError(null);

    let res: Response;
    try {
      res = await fetch("/api/transcribe", { method: "POST", body });
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "Request failed");
      return;
    }
    if (!res.body) {
      setStatus("error");
      setError("No response stream");
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let doneBase: string | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";
      for (const evt of events) {
        const dataLine = evt.split("\n").find((l) => l.startsWith("data:"));
        if (!dataLine) continue;
        let payload: { type: string; message?: string; base?: string };
        try {
          payload = JSON.parse(dataLine.slice(5).trim());
        } catch {
          continue;
        }
        if (payload.type === "progress") pushLine(payload.message ?? "");
        else if (payload.type === "error") {
          setStatus("error");
          setError(payload.message ?? "Transcription failed");
          return;
        } else if (payload.type === "done") {
          doneBase = payload.base ?? null;
          pushLine("Done.");
        }
      }
    }

    setStatus("done");
    router.refresh();
    if (doneBase) router.push(`/transcript/${encodeURIComponent(doneBase)}`);
  }

  function onSubmitFile(e: React.FormEvent) {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    void run(fd);
  }

  function onSubmitUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) return;
    const fd = new FormData();
    fd.append("url", url.trim());
    void run(fd);
  }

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

      {(busy || lines.length > 0 || error) && (
        <div className="mt-5 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
          <div className="mb-1 flex items-center gap-2 text-xs">
            {busy && <Spinner />}
            <span className={error ? "text-red-400" : "text-neutral-400"}>
              {error ? `Error: ${error}` : busy ? "Transcribing…" : "Finished"}
            </span>
          </div>
          {lines.length > 0 && (
            <pre className="max-h-40 overflow-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-neutral-500">
              {lines.join("\n")}
            </pre>
          )}
        </div>
      )}
    </section>
  );
}

function Spinner() {
  return (
    <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-neutral-600 border-t-indigo-400" />
  );
}
