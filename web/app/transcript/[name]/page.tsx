import Link from "next/link";
import { notFound } from "next/navigation";
import { loadTranscript } from "../../lib/transcripts";
import { TranscriptView } from "../../components/TranscriptView";

export const dynamic = "force-dynamic";

export default async function TranscriptPage({
  params,
}: {
  params: Promise<{ name: string }>;
}) {
  const { name } = await params;
  const base = decodeURIComponent(name);
  const loaded = await loadTranscript(base);
  if (!loaded) notFound();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-xs text-neutral-500 hover:text-neutral-300">
          ← all transcripts
        </Link>
        <h1 className="mt-2 break-words text-xl font-semibold tracking-tight">{base}</h1>
        <p className="mt-1 text-xs text-neutral-500">
          {loaded.result.segments.length} segments · source: {loaded.result.source}
        </p>
      </div>

      <TranscriptView
        base={base}
        segments={loaded.result.segments}
        hasTimings={loaded.hasTimings}
      />
    </div>
  );
}
