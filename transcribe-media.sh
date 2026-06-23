#!/usr/bin/env bash
# Transcribe local media files with the on-device Whisper pipeline (no YouTube).
#
# Usage:
#   ./transcribe-media.sh                 # transcribe every file in ./media
#   ./transcribe-media.sh media/foo.m4a   # transcribe one file
#   ./transcribe-media.sh media/foo.m4a -f txt   # choose output format
#
# Output is written next to each input as <name>.<ext> (default .srt).
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$repo"

# Make the user-level yt-dlp/ffmpeg binaries discoverable (see README).
export PATH="$HOME/Library/Python/3.9/bin:$repo/.tools:$PATH"

if [ ! -f dist/cli.js ]; then
  echo "dist/cli.js not found — run 'npm run build' first." >&2
  exit 1
fi

# Default format is srt; allow overriding via -f <fmt> anywhere in the args.
format="srt"
files=()
while [ $# -gt 0 ]; do
  case "$1" in
    -f|--format) format="$2"; shift 2 ;;
    *) files+=("$1"); shift ;;
  esac
done

# No explicit files → pick up everything in ./media (excluding the README).
if [ ${#files[@]} -eq 0 ]; then
  shopt -s nullglob
  for f in media/*; do
    case "$f" in
      media/README.md|media/*.srt|media/*.txt|media/*.vtt|media/*.json) ;;
      *) files+=("$f") ;;
    esac
  done
  shopt -u nullglob
fi

if [ ${#files[@]} -eq 0 ]; then
  echo "No media files found. Drop a file in ./media or pass a path." >&2
  exit 1
fi

ext="$format"
[ "$format" = "json" ] && ext="json"

for f in "${files[@]}"; do
  if [ ! -f "$f" ]; then
    echo "Skipping (not a file): $f" >&2
    continue
  fi
  out="${f%.*}.${ext}"
  echo ">> Transcribing $f -> $out"
  node dist/cli.js --file "$f" -f "$format" -o "$out"
done
