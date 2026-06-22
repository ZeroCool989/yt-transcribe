import type { Segment } from "./types.js";

/** A raw cue parsed from a WebVTT file, before dedupe/merging. */
interface RawCue {
  start: number;
  end: number;
  text: string;
}

const TIMESTAMP =
  /(\d{1,2}):(\d{2}):(\d{2})[.,](\d{1,3})|(\d{1,2}):(\d{2})[.,](\d{1,3})/;

const CUE_TIMING =
  /^((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*-->\s*((?:\d{1,2}:)?\d{1,2}:\d{2}[.,]\d{1,3})/;

/** Parse a WebVTT timestamp ("HH:MM:SS.mmm" or "MM:SS.mmm") into seconds. */
export function parseTimestamp(value: string): number {
  const m = TIMESTAMP.exec(value.trim());
  if (!m) return 0;
  if (m[1] !== undefined) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    const s = Number(m[3]);
    const ms = Number(m[4]!.padEnd(3, "0"));
    return h * 3600 + min * 60 + s + ms / 1000;
  }
  const min = Number(m[5]);
  const s = Number(m[6]);
  const ms = Number(m[7]!.padEnd(3, "0"));
  return min * 60 + s + ms / 1000;
}

/**
 * Strip WebVTT inline markup from cue text:
 *  - timing tags like <00:00:01.000>
 *  - voice/style tags like <c>, </c>, <c.colorE5E5E5>
 * Collapses whitespace and decodes the common HTML entities VTT uses.
 */
export function stripInlineTags(text: string): string {
  return decodeEntities(text.replace(/<[^>]*>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ");
}

/**
 * Parse a WebVTT document into ordered {@link Segment}s.
 *
 * Handles YouTube's rolling auto-captions: consecutive cues frequently repeat
 * the previous line as new words scroll in. When a cue's text is contained in
 * (or equals) the previous cue's text, the cues are merged rather than emitted
 * twice, so the transcript reads cleanly.
 */
export function parseVtt(content: string): Segment[] {
  const normalized = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const blocks = normalized.split(/\n\n+/);
  const cues: RawCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    let timingLineIndex = -1;
    let timing: RegExpExecArray | null = null;

    for (let i = 0; i < lines.length; i++) {
      const candidate = CUE_TIMING.exec(lines[i]!.trim());
      if (candidate) {
        timingLineIndex = i;
        timing = candidate;
        break;
      }
    }
    if (!timing || timingLineIndex < 0) continue;

    const start = parseTimestamp(timing[1]!);
    const end = parseTimestamp(timing[2]!);
    const rawText = lines.slice(timingLineIndex + 1).join(" ");
    const text = stripInlineTags(rawText);
    if (text.length === 0) continue;

    cues.push({ start, end, text });
  }

  return dedupeRolling(cues);
}

/**
 * Collapse YouTube's rolling-duplicate cues.
 *
 * If the current cue's text is a superset of the previous (the previous text
 * is a prefix/substring of the current), we replace the previous segment and
 * extend its end time. If it's a subset (contained in the previous), we extend
 * the previous segment's end time and drop the duplicate. Otherwise the cue is
 * appended as a new segment.
 */
function dedupeRolling(cues: RawCue[]): Segment[] {
  const out: Segment[] = [];

  for (const cue of cues) {
    const prev = out[out.length - 1];
    if (prev) {
      const a = normalizeForCompare(prev.text);
      const b = normalizeForCompare(cue.text);
      if (a === b) {
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }
      if (b.includes(a)) {
        // Current cue contains the previous one in full → it's the grown line.
        prev.text = cue.text;
        prev.start = Math.min(prev.start, cue.start);
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }
      if (a.includes(b)) {
        // Previous already contains this cue → just extend timing.
        prev.end = Math.max(prev.end, cue.end);
        continue;
      }
    }
    out.push({ start: cue.start, end: cue.end, text: cue.text });
  }

  return out;
}

function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}
