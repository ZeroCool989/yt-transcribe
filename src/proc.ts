import { spawn, type SpawnOptions } from "node:child_process";

/** Thrown when a required external binary (yt-dlp, ffmpeg) is not on PATH. */
export class MissingBinaryError extends Error {
  readonly binary: string;
  constructor(binary: string, installHint: string) {
    super(`Required binary "${binary}" was not found on PATH.\n${installHint}`);
    this.name = "MissingBinaryError";
    this.binary = binary;
  }
}

/** Install hints surfaced when a binary is missing. */
export const INSTALL_HINTS: Record<string, string> = {
  "yt-dlp":
    'Install it with:  brew install yt-dlp   (or: pipx install yt-dlp)\nSee https://github.com/yt-dlp/yt-dlp#installation',
  ffmpeg: "Install it with:  brew install ffmpeg\nSee https://ffmpeg.org/download.html",
};

function hintFor(binary: string): string {
  return INSTALL_HINTS[binary] ?? `Please install "${binary}" and ensure it is on your PATH.`;
}

/** Result of running a child process to completion. */
export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

/**
 * Run a command to completion, capturing stdout/stderr as UTF-8 strings.
 * Rejects with {@link MissingBinaryError} if the binary is missing (ENOENT),
 * and with a descriptive Error on a non-zero exit code.
 */
export function run(
  command: string,
  args: string[],
  options: SpawnOptions = {},
): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";

    child.stdout?.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") {
        reject(new MissingBinaryError(command, hintFor(command)));
      } else {
        reject(err);
      }
    });

    child.on("close", (code) => {
      const exit = code ?? 0;
      if (exit !== 0) {
        reject(
          new Error(
            `Command "${command} ${args.join(" ")}" exited with code ${exit}.\n${stderr.trim()}`,
          ),
        );
      } else {
        resolve({ code: exit, stdout, stderr });
      }
    });
  });
}

/**
 * Run a command and collect its stdout as raw bytes (a single Buffer).
 * stderr is captured as text and included in error messages.
 * Used to read ffmpeg's raw PCM output from a pipe.
 */
export function runBinary(
  command: string,
  args: string[],
  options: SpawnOptions = {},
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: ["ignore", "pipe", "pipe"] });
    const chunks: Buffer[] = [];
    let stderr = "";

    child.stdout?.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
    });
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err: NodeJS.ErrnoException) => {
      if (err.code === "ENOENT") {
        reject(new MissingBinaryError(command, hintFor(command)));
      } else {
        reject(err);
      }
    });

    child.on("close", (code) => {
      const exit = code ?? 0;
      if (exit !== 0) {
        reject(
          new Error(
            `Command "${command} ${args.join(" ")}" exited with code ${exit}.\n${stderr.trim()}`,
          ),
        );
      } else {
        resolve(Buffer.concat(chunks));
      }
    });
  });
}

/**
 * Check whether a binary is invocable (e.g. `yt-dlp --version`).
 * Returns true on a clean exit, false on ENOENT. Re-throws other errors.
 */
export async function hasBinary(command: string, versionArg = "--version"): Promise<boolean> {
  try {
    await run(command, [versionArg]);
    return true;
  } catch (err) {
    if (err instanceof MissingBinaryError) return false;
    // A non-zero exit from --version still means the binary exists.
    return true;
  }
}
