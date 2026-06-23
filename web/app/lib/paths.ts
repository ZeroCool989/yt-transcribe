import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Repo root = the parent of this Next app (the yt-transcribe CLI package).
 * Override with YT_TRANSCRIBE_ROOT if the app is run from elsewhere.
 */
export const REPO_ROOT = process.env.YT_TRANSCRIBE_ROOT
  ? path.resolve(process.env.YT_TRANSCRIBE_ROOT)
  : path.resolve(process.cwd(), "..");

/** Where downloaded media + transcripts live. */
export const MEDIA_DIR = process.env.MEDIA_DIR
  ? path.resolve(process.env.MEDIA_DIR)
  : path.join(REPO_ROOT, "media");

/**
 * Make the user-level yt-dlp/ffmpeg binaries discoverable to spawned
 * processes, mirroring transcribe-media.sh. Safe to call repeatedly; only
 * prepends directories that actually exist and aren't already on PATH.
 */
export function ensureToolsOnPath(): void {
  const candidates = [
    path.join(REPO_ROOT, ".tools"),
    path.join(homedir(), "Library", "Python", "3.9", "bin"),
  ];
  const current = (process.env.PATH ?? "").split(path.delimiter);
  const prepend = candidates.filter((dir) => existsSync(dir) && !current.includes(dir));
  if (prepend.length > 0) {
    process.env.PATH = [...prepend, ...current].join(path.delimiter);
  }
}
