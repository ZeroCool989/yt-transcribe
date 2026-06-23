import {
  assertBinaries,
  cookieArgs,
  downloadAudio,
  extractVideoId,
  fetchCaptions,
  watchUrl,
  type CookieOptions,
} from "./download.js";
import { DEFAULT_MODEL, transcribeAudio } from "./transcribe.js";
import type { ProgressCallback, Segment, TranscriptResult } from "./types.js";

export interface TranscribeVideoOptions extends CookieOptions {
  /** Caption language code to request. Default "en". */
  language?: string;
  /** Whisper model id. Default {@link DEFAULT_MODEL}. */
  model?: string;
  /** Skip captions and always run on-device ASR. Default false. */
  forceWhisper?: boolean;
  /** Whisper window size in seconds. Default 30. */
  chunkLengthS?: number;
  /** Progress messages, intended for stderr. */
  onProgress?: ProgressCallback;
}

/**
 * Produce a transcript for a YouTube video.
 *
 * Strategy: try existing captions first (fast, free, exact). If none exist
 * — or `forceWhisper` is set — download the audio and transcribe it locally
 * with Whisper. Transcription runs fully on-device.
 */
export async function transcribeVideo(
  input: string,
  options: TranscribeVideoOptions = {},
): Promise<TranscriptResult> {
  const {
    language = "en",
    model = DEFAULT_MODEL,
    forceWhisper = false,
    chunkLengthS = 30,
    onProgress,
  } = options;

  const videoId = extractVideoId(input);
  const url = watchUrl(videoId);
  const ytdlpArgs = cookieArgs(options);

  await assertBinaries();

  if (!forceWhisper) {
    const captions = await fetchCaptions(url, language, onProgress, ytdlpArgs);
    if (captions && captions.length > 0) {
      onProgress?.(`Found captions (${captions.length} segments).`);
      return { videoId, source: "captions", language, segments: captions };
    }
    onProgress?.("No captions found; falling back to local transcription.");
  }

  const audio = await downloadAudio(url, onProgress, ytdlpArgs);
  const segments: Segment[] = await transcribeAudio(audio, {
    model,
    chunkLengthS,
    onProgress,
  });

  return { videoId, source: "whisper", language, segments };
}

export {
  extractVideoId,
  fetchCaptions,
  downloadAudio,
  assertBinaries,
  watchUrl,
  cookieArgs,
} from "./download.js";
export type { CookieOptions } from "./download.js";
export { transcribeAudio, DEFAULT_MODEL, SAMPLE_RATE } from "./transcribe.js";
export { parseVtt, parseTimestamp, stripInlineTags } from "./vtt.js";
export {
  render,
  formatTimestamp,
  toTxt,
  toSrt,
  toVtt,
  toJson,
  extensionFor,
} from "./format.js";
export { MissingBinaryError } from "./proc.js";
export type {
  Segment,
  TranscriptResult,
  TranscriptSource,
  OutputFormat,
  ProgressCallback,
} from "./types.js";
export { OUTPUT_FORMATS } from "./types.js";
