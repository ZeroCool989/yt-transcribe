/** A single contiguous span of transcript text with timing in seconds. */
export interface Segment {
  /** Start time in seconds (>= 0). */
  start: number;
  /** End time in seconds (>= start). */
  end: number;
  /** Cleaned, single-line text for this span. */
  text: string;
}

/** Where a transcript came from. */
export type TranscriptSource = "captions" | "whisper";

/** The full result of transcribing a video or local file. */
export interface TranscriptResult {
  /** The 11-character YouTube video id, when the input was a YouTube video. */
  videoId?: string;
  /** The local file path, when transcribing a file rather than a video. */
  inputFile?: string;
  /** How the transcript was produced. */
  source: TranscriptSource;
  /** BCP-47-ish language code requested (e.g. "en"). */
  language: string;
  /** Ordered transcript segments. */
  segments: Segment[];
}

/** Supported output formats. */
export type OutputFormat = "txt" | "srt" | "vtt" | "json";

/** The set of valid output formats, for validation. */
export const OUTPUT_FORMATS: readonly OutputFormat[] = ["txt", "srt", "vtt", "json"];

/** Progress callback used to report long-running work to the caller (stderr in the CLI). */
export type ProgressCallback = (message: string) => void;
