# yt-transcribe web UI

A small Next.js (App Router) + Tailwind front end for reading and downloading
the transcripts in `../media`, and for transcribing new files in the browser.
It calls the `yt-transcribe` library directly (server-side) — Whisper still runs
fully on-device.

## Run it

From the repo root:

```bash
npm run web
```

(or `bash web/dev.sh`) — this sets `PATH` so the in-browser transcribe button can
find `yt-dlp`/`ffmpeg`, installs deps on first run, and serves
**http://localhost:5173**.

## What it does

- **Home** — lists every transcript in `media/` (newest first) and an
  upload/URL panel to make new ones.
- **Viewer** (`/transcript/<name>`) — timestamped segments, full-text search,
  copy-to-clipboard, and one-click download as **txt / srt / vtt / json**
  (rendered on the fly by the library's `render()`).
- **Transcribe** (`POST /api/transcribe`) — accepts an uploaded audio/video file
  or a YouTube URL, runs the on-device pipeline, and streams progress over SSE.
  Results are saved into `media/` as `<name>.json` + `<name>.srt`.

YouTube URLs are subject to the same network block as the CLI; uploading an
already-downloaded file is the reliable path.

## Notes

- Transcripts/segments are read with the library's `parseVtt` (which also parses
  `.srt`) and `JSON.parse` for `.json`.
- Heavy native deps (`@huggingface/transformers`, `onnxruntime-node`) and the
  `yt-transcribe` package are kept external via `serverExternalPackages` so Next
  doesn't bundle them.
- Override locations with env vars: `YT_TRANSCRIBE_ROOT`, `MEDIA_DIR`.
