"use client";

import { useMemo, useState } from "react";
import type { Segment } from "yt-transcribe";

const FORMATS = ["txt", "srt", "vtt", "json"] as const;
type Format = (typeof FORMATS)[number];

function fmtTime(s: number): string {
  const total = Math.max(0, Math.floor(s));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = `${m}`.padStart(2, "0");
  const ss = `${sec}`.padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function TranscriptView({
  base,
  segments,
  hasTimings,
}: {
  base: string;
  segments: Segment[];
  hasTimings: boolean;
}) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return segments;
    return segments.filter((s) => s.text.toLowerCase().includes(q));
  }, [segments, query]);

  async function copyAll() {
    await navigator.clipboard.writeText(segments.map((s) => s.text).join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search transcript…"
          className="min-w-[12rem] flex-1 rounded-md border border-neutral-700 bg-neutral-950 px-3 py-1.5 text-sm text-neutral-100 placeholder:text-neutral-600 focus:border-indigo-500 focus:outline-none"
        />
        <button
          onClick={copyAll}
          className="rounded-md border border-neutral-700 px-3 py-1.5 text-sm text-neutral-200 transition hover:bg-neutral-800"
        >
          {copied ? "Copied!" : "Copy text"}
        </button>
        <div className="flex items-center gap-1">
          {FORMATS.map((f) => (
            <a
              key={f}
              href={`/api/transcripts/${encodeURIComponent(base)}?format=${f}`}
              download
              className="rounded-md bg-neutral-800 px-2.5 py-1.5 text-xs font-medium uppercase text-neutral-200 transition hover:bg-neutral-700"
            >
              {f}
            </a>
          ))}
        </div>
      </div>

      {query && (
        <p className="text-xs text-neutral-500">
          {filtered.length} of {segments.length} segments match “{query}”.
        </p>
      )}

      <ol className="space-y-1">
        {filtered.map((seg, i) => (
          <li
            key={`${seg.start}-${i}`}
            className="group flex gap-3 rounded-md px-2 py-1.5 hover:bg-neutral-900"
          >
            {hasTimings && (
              <span className="shrink-0 select-none pt-0.5 font-mono text-xs text-neutral-600 group-hover:text-indigo-400">
                {fmtTime(seg.start)}
              </span>
            )}
            <span className="text-sm leading-relaxed text-neutral-200">{seg.text}</span>
          </li>
        ))}
      </ol>

      {filtered.length === 0 && (
        <p className="py-8 text-center text-sm text-neutral-600">No matching lines.</p>
      )}
    </div>
  );
}
