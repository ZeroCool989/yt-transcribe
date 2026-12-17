"use client";

import Link from "next/link";
import { useTranscribe, type TranscribeErrorKind } from "./TranscribeProvider";

/** Extra guidance shown under the error, tailored to why the job failed. */
const ERROR_HINTS: Record<TranscribeErrorKind, string> = {
  youtube:
    "YouTube refused the download (it can require sign-in or rate-limit this machine). Try again in a moment — or download the video and upload the file instead.",
  network:
    "Couldn't reach the network. Check your connection and try again, or upload an already-downloaded file.",
  binary:
    "A required tool (yt-dlp / ffmpeg) wasn't found on PATH. Start the app with `npm run web` so the tools are wired up.",
  generic: "Something went wrong. Try again.",
};

export function TranscribeStatusBar() {
  const { status, label, lines, error, errorKind, doneBase, retry, dismiss } =
    useTranscribe();

  if (status === "idle") return null;

  const lastLine = lines[lines.length - 1] ?? "";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-4">
      <div className="pointer-events-auto w-full max-w-xl rounded-xl border border-neutral-700 bg-neutral-900/95 p-4 shadow-2xl shadow-black/50 backdrop-blur">
        {status === "running" && (
          <div className="flex items-center gap-3">
            <span className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-neutral-600 border-t-indigo-400" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-neutral-100">
                Transcribing {label}
              </div>
              <div className="truncate text-xs text-neutral-500">
                {lastLine || "Working…"}
              </div>
            </div>
            <span className="shrink-0 text-xs text-neutral-600">
              keeps running as you browse
            </span>
          </div>
        )}

        {status === "done" && (
          <div className="flex items-center gap-3">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs text-emerald-400">
              ✓
            </span>
            <div className="min-w-0 flex-1 truncate text-sm text-neutral-200">
              Finished transcribing {label}
            </div>
            {doneBase && (
              <Link
                href={`/transcript/${encodeURIComponent(doneBase)}`}
                onClick={dismiss}
                className="shrink-0 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
              >
                View transcript
              </Link>
            )}
            <button
              onClick={dismiss}
              className="shrink-0 rounded-md px-2 py-1.5 text-xs text-neutral-500 hover:text-neutral-300"
            >
              Dismiss
            </button>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-2">
            <div className="flex items-start gap-3">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-500/20 text-xs text-red-400">
                !
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-red-300">
                  Couldn&apos;t transcribe {label}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                  {ERROR_HINTS[errorKind ?? "generic"]}
                </p>
                {error && (
                  <details className="mt-1">
                    <summary className="cursor-pointer text-xs text-neutral-600 hover:text-neutral-400">
                      Details
                    </summary>
                    <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-neutral-500">
                      {error}
                    </pre>
                  </details>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={dismiss}
                className="rounded-md px-3 py-1.5 text-xs text-neutral-400 hover:text-neutral-200"
              >
                Dismiss
              </button>
              <button
                onClick={retry}
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-500"
              >
                Try again
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
