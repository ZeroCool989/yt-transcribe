import { stat } from "node:fs/promises";
import {
  assertBinaries,
  cookieArgs,
  decodeAudioFile,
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

/** Options for {@link transcribeFile}. */
export interface TranscribeFileOptions {
  /** Whisper model id. Default {@link DEFAULT_MODEL}. */
  model?: string;
  /** Whisper window size in seconds. Default 30. */
  chunkLengthS?: number;
  /** Language label recorded on the result. Default "en". */
  language?: string;
  /** Progress messages, intended for stderr. */
  onProgress?: ProgressCallback;
}

/**
 * Transcribe a local audio or video file with Whisper, fully on-device.
 *
 * This bypasses YouTube entirely — useful when the media has already been
 * downloaded (e.g. through a browser) or is not from YouTube at all. Only
 * ffmpeg is required; yt-dlp is not.
 */
export async function transcribeFile(
  path: string,
  options: TranscribeFileOptions = {},
): Promise<TranscriptResult> {
  const { model = DEFAULT_MODEL, chunkLengthS = 30, language = "en", onProgress } = options;

  let stats;
  try {
    stats = await stat(path);
  } catch {
    throw new Error(`Input file not found: "${path}"`);
  }
  if (!stats.isFile()) {
    throw new Error(`Input path is not a file: "${path}"`);
  }

  await assertBinaries(["ffmpeg"]);

  const audio = await decodeAudioFile(path, onProgress);
  const segments: Segment[] = await transcribeAudio(audio, {
    model,
    chunkLengthS,
    onProgress,
  });

  return { inputFile: path, source: "whisper", language, segments };
}

export {
  extractVideoId,
  fetchCaptions,
  downloadAudio,
  decodeAudioFile,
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
