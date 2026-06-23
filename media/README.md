# Drop zone for local transcription

Put downloaded audio/video files here (`.m4a`, `.mp3`, `.mp4`, `.webm`, `.wav`, …),
then transcribe them locally with Whisper — no YouTube fetch, ffmpeg only.

From the repo root:

```bash
# Transcribe one file → writes <name>.srt next to it
./transcribe-media.sh media/oWHCyLfUgUw.m4a

# Or transcribe every media file in this folder at once
./transcribe-media.sh
```

Pick the output format with `-f txt|srt|vtt|json` (default `srt`):

```bash
./transcribe-media.sh media/talk.mp4 -f txt
```

Files in this folder are git-ignored — only this README is tracked.
