#!/usr/bin/env bash
# Launch the transcript viewer / transcriber web app.
# Sets up PATH so the in-browser "Transcribe" button can find yt-dlp + ffmpeg
# (same as transcribe-media.sh), then starts Next.js on http://localhost:5173.
set -euo pipefail

web="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$web/.." && pwd)"

export PATH="$HOME/Library/Python/3.9/bin:$repo/.tools:$PATH"

cd "$web"
if [ ! -d node_modules ]; then
  echo "Installing web dependencies…"
  npm install
fi

exec npm run dev
