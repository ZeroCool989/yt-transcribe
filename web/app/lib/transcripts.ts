import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { parseVtt, type Segment, type TranscriptResult } from "yt-transcribe";
import { MEDIA_DIR } from "./paths";

const TRANSCRIPT_EXTS = new Set([".srt", ".vtt", ".json", ".txt"]);
const MEDIA_EXTS = new Set([".mp3", ".m4a", ".mp4", ".webm", ".wav", ".aac", ".ogg", ".opus", ".flac", ".mov", ".mkv"]);

/** Preferred transcript source for rendering segments: json > vtt > srt > txt. */
const FORMAT_RANK: Record<string, number> = { ".json": 0, ".vtt": 1, ".srt": 2, ".txt": 3 };

export interface TranscriptSummary {
  /** Base name (filename without the transcript extension); used as the route id. */
  base: string;
  /** The transcript file we will read for segments. */
  file: string;
  ext: string;
  /** A companion media file (mp3/mp4…) sharing the base, if present. */
  mediaFile: string | null;
  segmentCount: number;
  modifiedMs: number;
}

export interface LoadedTranscript {
  base: string;
  result: TranscriptResult;
  /** True when timings are real (json/srt/vtt); false for plain txt. */
  hasTimings: boolean;
}

async function listMediaDir(): Promise<string[]> {
  try {
    return await readdir(MEDIA_DIR);
  } catch {
    return [];
  }
}

/** List every transcript in the media folder, newest first. */
export async function listTranscripts(): Promise<TranscriptSummary[]> {
  const entries = await listMediaDir();
  const mediaByBase = new Map<string, string>();
  const transcriptByBase = new Map<string, string>();

  for (const name of entries) {
    const ext = path.extname(name).toLowerCase();
    const base = name.slice(0, name.length - ext.length);
    if (MEDIA_EXTS.has(ext)) {
      mediaByBase.set(base, name);
    } else if (TRANSCRIPT_EXTS.has(ext)) {
      const existing = transcriptByBase.get(base);
      if (!existing || FORMAT_RANK[ext]! < FORMAT_RANK[path.extname(existing).toLowerCase()]!) {
        transcriptByBase.set(base, name);
      }
    }
  }

  const summaries: TranscriptSummary[] = [];
  for (const [base, file] of transcriptByBase) {
    const full = path.join(MEDIA_DIR, file);
    let modifiedMs = 0;
    try {
      modifiedMs = (await stat(full)).mtimeMs;
    } catch {
      /* ignore */
    }
    const segments = await readSegments(full).catch(() => [] as Segment[]);
    summaries.push({
      base,
      file,
      ext: path.extname(file).toLowerCase(),
      mediaFile: mediaByBase.get(base) ?? null,
      segmentCount: segments.length,
      modifiedMs,
    });
  }

  return summaries.sort((a, b) => b.modifiedMs - a.modifiedMs);
}

/** Read a transcript file into segments, regardless of format. */
async function readSegments(fullPath: string): Promise<Segment[]> {
  const ext = path.extname(fullPath).toLowerCase();
  const content = await readFile(fullPath, "utf8");

  if (ext === ".json") {
    const parsed = JSON.parse(content) as TranscriptResult | Segment[];
    const segments = Array.isArray(parsed) ? parsed : parsed.segments;
    return segments ?? [];
  }
  if (ext === ".srt" || ext === ".vtt") {
    // parseVtt accepts both "." and "," timestamp separators, so it reads SRT too.
    return parseVtt(content);
  }
  // Plain text: one line per segment, no timings.
  return content
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((text) => ({ start: 0, end: 0, text }));
}

/** Load a single transcript by its base name into a TranscriptResult. */
export async function loadTranscript(base: string): Promise<LoadedTranscript | null> {
  const summaries = await listTranscripts();
  const summary = summaries.find((s) => s.base === base);
  if (!summary) return null;

  const full = path.join(MEDIA_DIR, summary.file);
  const segments = await readSegments(full);
  const hasTimings = summary.ext !== ".txt";

  return {
    base,
    hasTimings,
    result: {
      inputFile: summary.mediaFile ?? summary.file,
      source: "whisper",
      language: "en",
      segments,
    },
  };
}
