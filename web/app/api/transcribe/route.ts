import { writeFile } from "node:fs/promises";
import path from "node:path";
import {
  toJson,
  toSrt,
  transcribeFile,
  transcribeVideo,
  type TranscriptResult,
} from "yt-transcribe";
import { ensureToolsOnPath, MEDIA_DIR } from "../../lib/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Keep a filename safe and readable: drop path separators + odd characters. */
function sanitizeBase(name: string): string {
  const stem = name.replace(/\.[^.]+$/, "");
  const cleaned = stem.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^_+|_+$/g, "");
  return cleaned || "transcript";
}

type ErrorKind = "youtube" | "network" | "binary" | "generic";

/**
 * Turn a raw library/yt-dlp error into a short, friendly message + a kind the
 * UI can use to show the right hint ("YouTube refused", "try again", …).
 */
function classifyError(err: unknown): { kind: ErrorKind; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const text = raw.toLowerCase();

  // Missing yt-dlp / ffmpeg on PATH.
  if (
    text.includes("not found") &&
    (text.includes("yt-dlp") || text.includes("ffmpeg") || text.includes("install"))
  ) {
    return { kind: "binary", message: raw };
  }

  // YouTube actively refusing the download.
  if (
    /sign in to confirm|not a bot|http error 403|403 forbidden|video unavailable|private video|this video is|members-only|age[- ]restrict|geo|blocked|removed by the uploader|429|too many requests/.test(
      text,
    )
  ) {
    return {
      kind: "youtube",
      message: "YouTube refused the download for this video.",
    };
  }

  // Network / DNS / connection problems (incl. the sandbox network block).
  if (
    /getaddrinfo|enotfound|econnrefused|econnreset|etimedout|network is unreachable|temporary failure in name resolution|unable to download|failed to resolve|connection (refused|reset|timed out)/.test(
      text,
    )
  ) {
    return {
      kind: "network",
      message: "Couldn't reach YouTube from this machine (network blocked or offline).",
    };
  }

  return { kind: "generic", message: raw };
}

export async function POST(req: Request): Promise<Response> {
  ensureToolsOnPath();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError("Expected multipart form data.", 400);
  }

  const file = form.get("file");
  const url = (form.get("url") as string | null)?.trim() || null;

  if (!file && !url) {
    return jsonError("Provide a file or a URL.", 400);
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      const onProgress = (message: string) => send({ type: "progress", message });

      try {
        let result: TranscriptResult;
        let base: string;

        if (file && file instanceof File && file.size > 0) {
          const ext = path.extname(file.name) || ".bin";
          base = sanitizeBase(file.name);
          const mediaPath = path.join(MEDIA_DIR, `${base}${ext}`);
          onProgress(`Saving ${file.name}…`);
          await writeFile(mediaPath, Buffer.from(await file.arrayBuffer()));
          result = await transcribeFile(mediaPath, { onProgress });
        } else if (url) {
          onProgress(`Fetching ${url}…`);
          result = await transcribeVideo(url, { onProgress });
          base = sanitizeBase(result.videoId ?? "youtube");
        } else {
          send({ type: "error", message: "Empty upload." });
          controller.close();
          return;
        }

        onProgress("Saving transcript…");
        await writeFile(path.join(MEDIA_DIR, `${base}.json`), toJson(result));
        await writeFile(path.join(MEDIA_DIR, `${base}.srt`), toSrt(result));

        send({ type: "done", base, segments: result.segments.length });
      } catch (err) {
        const { kind, message } = classifyError(err);
        send({ type: "error", kind, message });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}

function jsonError(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}
