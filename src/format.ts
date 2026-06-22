import type { OutputFormat, Segment, TranscriptResult } from "./types.js";

/**
 * Format a time in seconds as "HH:MM:SS<sep>mmm".
 * Use "," for SRT and "." for WebVTT. Negative/NaN values clamp to 0.
 */
export function formatTimestamp(seconds: number, separator: "," | "." = ","): string {
  const total = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const ms = Math.round(total * 1000);
  const hh = Math.floor(ms / 3_600_000);
  const mm = Math.floor((ms % 3_600_000) / 60_000);
  const ss = Math.floor((ms % 60_000) / 1000);
  const millis = ms % 1000;
  return (
    `${pad(hh, 2)}:${pad(mm, 2)}:${pad(ss, 2)}` + `${separator}${pad(millis, 3)}`
  );
}

function pad(value: number, width: number): string {
  return value.toString().padStart(width, "0");
}

/** Plain text: cleaned segment text, one line per segment. */
export function toTxt(result: TranscriptResult): string {
  return result.segments.map((s) => s.text).join("\n");
}

/** SubRip (.srt). */
export function toSrt(result: TranscriptResult): string {
  return result.segments
    .map((segment, i) => {
      const start = formatTimestamp(segment.start, ",");
      const end = formatTimestamp(endOf(segment), ",");
      return `${i + 1}\n${start} --> ${end}\n${segment.text}\n`;
    })
    .join("\n");
}

/** WebVTT (.vtt). */
export function toVtt(result: TranscriptResult): string {
  const cues = result.segments
    .map((segment) => {
      const start = formatTimestamp(segment.start, ".");
      const end = formatTimestamp(endOf(segment), ".");
      return `${start} --> ${end}\n${segment.text}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${cues}`;
}

/** Full structured result as pretty JSON. */
export function toJson(result: TranscriptResult): string {
  return JSON.stringify(result, null, 2);
}

/** Ensure end >= start for output (some sources have equal/inverted bounds). */
function endOf(segment: Segment): number {
  return Math.max(segment.end, segment.start);
}

/** Render a transcript in the requested format. */
export function render(result: TranscriptResult, format: OutputFormat): string {
  switch (format) {
    case "txt":
      return toTxt(result);
    case "srt":
      return toSrt(result);
    case "vtt":
      return toVtt(result);
    case "json":
      return toJson(result);
  }
}

/** File extension (without dot) for a given format. */
export function extensionFor(format: OutputFormat): string {
  return format;
}
