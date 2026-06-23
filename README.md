# yt-transcribe

Produce a transcript for a YouTube video — including videos that have **no
captions**.

1. First it tries to fetch the video's existing captions (manual first, then
   auto-generated). This is fast, free, and exact.
2. If there are none, it falls back to **local** speech-to-text on the audio.

Transcription runs **fully on-device**: no API keys, no audio uploaded to any
third party. Safe for work machines with compliance constraints.

---

## Requirements

You need two external binaries on your `PATH`. The tool detects them and fails
with a clear install hint (exit code `127`) if they're missing.

```bash
brew install yt-dlp ffmpeg
# or: pipx install yt-dlp  (and install ffmpeg via your package manager)
```

- **[yt-dlp](https://github.com/yt-dlp/yt-dlp)** — downloads captions and audio.
- **[ffmpeg](https://ffmpeg.org/)** — decodes audio to raw PCM.
- **Node 22+**.

## Install

```bash
npm install --onnxruntime-node-install-cuda=skip
npm run build
# optionally make the CLI available globally:
npm link
```

The `--onnxruntime-node-install-cuda=skip` flag avoids pulling CUDA artifacts on
machines without a GPU. Drop it if you want GPU acceleration.

## Usage

```bash
# Captions when available, else local Whisper — printed to stdout
yt-transcribe https://www.youtube.com/watch?v=VIDEO_ID

# Save as SubRip subtitles
yt-transcribe VIDEO_ID -f srt -o out.srt

# Force local transcription even if captions exist
yt-transcribe https://youtu.be/VIDEO_ID --force-whisper

# Use a larger model and 20-second chunks, emit JSON
yt-transcribe VIDEO_ID -m onnx-community/whisper-small.en --chunk 20 -f json

# Transcribe an already-downloaded audio/video file (no YouTube, ffmpeg only)
yt-transcribe --file ./talk.m4a -f srt -o talk.srt

# Pass cookies for age-gated or sign-in-required videos
yt-transcribe VIDEO_ID --cookies-from-browser chrome
yt-transcribe VIDEO_ID --cookies cookies.txt

# Progress goes to stderr, transcript to stdout — piping stays clean
yt-transcribe VIDEO_ID -f srt > out.srt
```

## Web UI

A Next.js + Tailwind front end lives in [`web/`](web/) for browsing, reading, and
downloading transcripts — and transcribing uploaded files in the browser
(progress streamed live). Run it from the repo root:

```bash
npm run web   # serves http://localhost:5173
```

During development (no build step needed):

```bash
npm run dev -- https://youtu.be/VIDEO_ID -f srt
```

## Options

| Option                      | Default                          | Description                                |
| --------------------------- | -------------------------------- | ------------------------------------------ |
| `-f, --format <fmt>`        | `txt`                            | Output format: `txt`, `srt`, `vtt`, `json` |
| `-o, --output <file>`       | stdout                           | Write the transcript to a file             |
| `-l, --language <code>`     | `en`                             | Caption language to request                |
| `-m, --model <id>`          | `onnx-community/whisper-base.en` | Whisper ONNX model id                      |
| `--force-whisper`           | `false`                          | Ignore captions, always run local ASR      |
| `--chunk <seconds>`         | `30`                             | Whisper window length in seconds           |
| `--file <path>`             | —                                | Transcribe a local audio/video file (skips YouTube; omit the URL) |
| `--cookies-from-browser <b>`| —                                | Load YouTube cookies from a browser (`chrome`, `safari`, …) |
| `--cookies <file>`          | —                                | Load YouTube cookies from a `cookies.txt` file |

Exit codes: `0` success, `1` runtime error, `2` invalid argument, `127` missing
binary.

## Programmatic API

```ts
import { transcribeVideo, render } from "yt-transcribe";

const result = await transcribeVideo("https://youtu.be/VIDEO_ID", {
  language: "en",
  forceWhisper: false,
  onProgress: (msg) => console.error(msg), // progress → stderr
});

console.log(result.source); // "captions" | "whisper"
console.log(render(result, "srt"));
```

To transcribe a local file instead of a YouTube video, use `transcribeFile`
(ffmpeg only — no yt-dlp, no captions step):

```ts
import { transcribeFile, render } from "yt-transcribe";

const result = await transcribeFile("./talk.m4a", {
  onProgress: (msg) => console.error(msg),
});
console.log(render(result, "srt"));
```

Both functions return a `TranscriptResult`:

```ts
interface TranscriptResult {
  videoId?: string; // set for YouTube input
  inputFile?: string; // set for local-file input
  source: "captions" | "whisper";
  language: string;
  segments: { start: number; end: number; text: string }[];
}
```

## Model size trade-offs

All models are English-only ONNX builds from `onnx-community`. Larger = more
accurate but slower and heavier to download. Pass with `-m`.

| Model                              | Params | Rel. speed | Accuracy  | Notes                          |
| ---------------------------------- | ------ | ---------- | --------- | ------------------------------ |
| `onnx-community/whisper-tiny.en`   | ~39M   | fastest    | basic     | quick drafts, low-resource     |
| `onnx-community/whisper-base.en`   | ~74M   | fast       | good      | **default** — balanced         |
| `onnx-community/whisper-small.en`  | ~244M  | moderate   | better    | noticeably better on hard audio|
| `onnx-community/whisper-medium.en` | ~769M  | slow       | best (CPU)| large download, heavy on CPU   |

Drop the `.en` suffix and use the multilingual variants (e.g.
`onnx-community/whisper-small`) for non-English audio.

## Scaling to heavy / GPU batch work

This tool uses [`@huggingface/transformers`](https://github.com/huggingface/transformers.js)
(Whisper via ONNX) so it runs anywhere Node does, with zero native setup beyond
the two binaries. For large batches or GPU throughput you can swap **only** the
ASR engine while keeping the rest of the pipeline (id extraction, caption fetch,
ffmpeg decode, formatters) intact:

- Replace `transcribeAudio` in `src/transcribe.ts` with a child-process call to
  [`faster-whisper`](https://github.com/SYSTRAN/faster-whisper) (CTranslate2,
  CUDA). Feed it the same audio and map its segment output back to the
  `Segment[]` shape. The orchestration in `src/index.ts` and all formatters stay
  unchanged.

## Tests

```bash
npm run typecheck
npm test
npm run build
```

Pure logic (formatters, the VTT parser, id extraction) is dependency-free, so
the test suite needs no network access and no external binaries.

## Terms of service & limits

- Downloading content from YouTube may be subject to YouTube's Terms of Service.
  Use this tool only with content you have the right to access and transcribe.
- Auto-generated captions are imperfect; local Whisper output is a best effort
  and may contain errors, especially on noisy audio, music, or accents.
- Transcription accuracy and speed depend on the chosen model and your hardware.
- No data leaves your machine: captions and audio are fetched directly via
  `yt-dlp`, and transcription runs locally via ONNX.

## License

MIT
