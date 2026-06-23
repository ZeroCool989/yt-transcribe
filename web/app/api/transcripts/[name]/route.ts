import { NextResponse } from "next/server";
import { render, type OutputFormat } from "yt-transcribe";
import { loadTranscript } from "../../../lib/transcripts";

export const dynamic = "force-dynamic";

const VALID: OutputFormat[] = ["txt", "srt", "vtt", "json"];
const MIME: Record<OutputFormat, string> = {
  txt: "text/plain; charset=utf-8",
  srt: "application/x-subrip; charset=utf-8",
  vtt: "text/vtt; charset=utf-8",
  json: "application/json; charset=utf-8",
};

export async function GET(
  req: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const base = decodeURIComponent(name);

  const formatParam = new URL(req.url).searchParams.get("format") ?? "txt";
  if (!VALID.includes(formatParam as OutputFormat)) {
    return NextResponse.json({ error: `Invalid format: ${formatParam}` }, { status: 400 });
  }
  const format = formatParam as OutputFormat;

  const loaded = await loadTranscript(base);
  if (!loaded) {
    return NextResponse.json({ error: "Transcript not found" }, { status: 404 });
  }

  const body = render(loaded.result, format);
  // Strip path separators from the download filename for safety.
  const safe = base.replace(/[/\\]/g, "_");

  return new NextResponse(body, {
    headers: {
      "Content-Type": MIME[format],
      "Content-Disposition": `attachment; filename="${safe}.${format}"`,
    },
  });
}
