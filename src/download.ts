import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hasBinary, MissingBinaryError, INSTALL_HINTS, run, runBinary } from "./proc.js";
import { parseVtt } from "./vtt.js";
import type { ProgressCallback, Segment } from "./types.js";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extract an 11-character YouTube video id from a URL or bare id.
 * Accepts watch URLs, youtu.be, /embed/, /shorts/, /live/, and a bare id.
 * Throws on anything that does not contain a valid id.
 */
export function extractVideoId(input: string): string {
  const trimmed = input.trim();

  if (VIDEO_ID.test(trimmed)) return trimmed;

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error(`Could not extract a YouTube video id from: "${input}"`);
  }

  const host = url.hostname.replace(/^www\./, "").toLowerCase();

  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    if (id && VIDEO_ID.test(id)) return id;
  }

  if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
    const v = url.searchParams.get("v");
    if (v && VIDEO_ID.test(v)) return v;

    const segments = url.pathname.split("/").filter(Boolean);
    const prefixes = new Set(["embed", "shorts", "live", "v"]);
    if (segments.length >= 2 && prefixes.has(segments[0]!)) {
      const id = segments[1]!;
      if (VIDEO_ID.test(id)) return id;
    }
  }

  throw new Error(`Could not extract a YouTube video id from: "${input}"`);
}

/** Canonical watch URL for a video id. */
export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** How to supply YouTube auth cookies to yt-dlp (needed for gated videos). */
export interface CookieOptions {
  /** Read cookies from an installed browser, e.g. "chrome", "safari", "firefox". */
  cookiesFromBrowser?: string;
  /** Read cookies from a Netscape-format cookies.txt file. */
  cookiesFile?: string;
}

/** Build the yt-dlp cookie arguments from {@link CookieOptions}. */
export function cookieArgs(options: CookieOptions = {}): string[] {
  const args: string[] = [];
  if (options.cookiesFromBrowser) {
    args.push("--cookies-from-browser", options.cookiesFromBrowser);
  }
  if (options.cookiesFile) {
    args.push("--cookies", options.cookiesFile);
  }
  return args;
}

/**
 * Verify the external binaries we rely on are installed.
 * Throws {@link MissingBinaryError} for the first missing one.
 */
export async function assertBinaries(binaries: readonly string[] = ["yt-dlp", "ffmpeg"]): Promise<void> {
  for (const bin of binaries) {
    if (!(await hasBinary(bin))) {
      throw new MissingBinaryError(bin, INSTALL_HINTS[bin] ?? `Install "${bin}" and add it to PATH.`);
    }
  }
}

/**
 * Try to fetch existing captions (manual first, then auto-generated) for a
 * video, converted to WebVTT. Returns parsed segments, or null if the video
 * has no captions in the requested language.
 */
export async function fetchCaptions(
  url: string,
  lang: string,
  onProgress?: ProgressCallback,
  ytdlpArgs: readonly string[] = [],
): Promise<Segment[] | null> {
  const dir = await mkdtemp(join(tmpdir(), "yt-transcribe-subs-"));
  try {
    onProgress?.("Checking for captions…");
    await run("yt-dlp", [
      ...ytdlpArgs,
      "--skip-download",
      "--write-subs",
      "--write-auto-subs",
      "--sub-langs",
      `${lang},${lang}-orig`,
      "--sub-format",
      "vtt/best",
      "--convert-subs",
      "vtt",
      "-o",
      join(dir, "%(id)s.%(ext)s"),
      url,
    ]);

    const files = (await readdir(dir)).filter((f) => f.endsWith(".vtt"));
    if (files.length === 0) return null;

    // Prefer a manual track over an auto track when both are present.
    files.sort((a, b) => score(a) - score(b));
    const chosen = files[0]!;

    const content = await readFile(join(dir, chosen), "utf8");
    const segments = parseVtt(content);
    return segments.length > 0 ? segments : null;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Auto-generated tracks contain ".orig" or "-orig"; rank them after manual ones. */
function score(filename: string): number {
  return /[.-]orig\.vtt$|\.auto\./i.test(filename) ? 1 : 0;
}

/**
 * Download bestaudio and decode it to raw mono 16 kHz f32le PCM via ffmpeg,
 * returning it as a Float32Array suitable for Whisper. Audio is streamed
 * through a pipe — no intermediate WAV file or decode dependency.
 */
export async function downloadAudio(
  url: string,
  onProgress?: ProgressCallback,
  ytdlpArgs: readonly string[] = [],
): Promise<Float32Array> {
  const dir = await mkdtemp(join(tmpdir(), "yt-transcribe-audio-"));
  try {
    onProgress?.("Downloading audio…");
    const template = join(dir, "audio.%(ext)s");
    await run("yt-dlp", [
      ...ytdlpArgs,
      "-f",
      "bestaudio/best",
      "--no-playlist",
      "-o",
      template,
      url,
    ]);

    const downloaded = (await readdir(dir)).filter((f) => f.startsWith("audio."));
    const audioFile = downloaded[0];
    if (!audioFile) {
      throw new Error("yt-dlp did not produce an audio file.");
    }

    return decodeAudioFile(join(dir, audioFile), onProgress);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/**
 * Decode any local audio/video file to raw mono 16 kHz f32le PCM via ffmpeg,
 * returning it as a Float32Array suitable for Whisper. ffmpeg accepts any
 * container/codec it was built with, so this works for both extracted audio
 * and full video files.
 */
export async function decodeAudioFile(
  path: string,
  onProgress?: ProgressCallback,
): Promise<Float32Array> {
  onProgress?.("Decoding audio…");
  const pcm = await runBinary("ffmpeg", [
    "-i",
    path,
    "-ar",
    "16000",
    "-ac",
    "1",
    "-f",
    "f32le",
    "-acodec",
    "pcm_f32le",
    "-loglevel",
    "error",
    "pipe:1",
  ]);

  return pcmBufferToFloat32(pcm);
}

/**
 * Reinterpret a Buffer of little-endian float32 samples as a Float32Array.
 * Copies into a correctly-aligned buffer so the result is independent of the
 * source Buffer's byteOffset.
 */
export function pcmBufferToFloat32(buffer: Buffer): Float32Array {
  const usableBytes = buffer.byteLength - (buffer.byteLength % 4);
  const out = new Float32Array(usableBytes / 4);
  for (let i = 0; i < out.length; i++) {
    out[i] = buffer.readFloatLE(i * 4);
  }
  return out;
}
