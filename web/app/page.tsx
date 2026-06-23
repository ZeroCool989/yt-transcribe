import Link from "next/link";
import { listTranscripts } from "./lib/transcripts";
import { TranscribePanel } from "./components/TranscribePanel";

export const dynamic = "force-dynamic";

function relativeTime(ms: number): string {
  if (!ms) return "";
  const diff = Date.now() - ms;
  const mins = Math.round(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

export default async function HomePage() {
  const transcripts = await listTranscripts();

  return (
    <div className="space-y-10">
      <TranscribePanel />

      <section>
        <h2 className="mb-4 text-sm font-medium uppercase tracking-wide text-neutral-500">
          Transcripts ({transcripts.length})
        </h2>

        {transcripts.length === 0 ? (
          <p className="rounded-lg border border-dashed border-neutral-800 px-4 py-10 text-center text-sm text-neutral-500">
            No transcripts yet. Upload a file above, or drop one in the{" "}
            <code className="text-neutral-400">media/</code> folder.
          </p>
        ) : (
          <ul className="divide-y divide-neutral-800 overflow-hidden rounded-lg border border-neutral-800">
            {transcripts.map((t) => (
              <li key={t.base}>
                <Link
                  href={`/transcript/${encodeURIComponent(t.base)}`}
                  className="flex items-center justify-between gap-4 px-4 py-3 transition hover:bg-neutral-900"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-neutral-100">{t.base}</div>
                    <div className="mt-0.5 flex gap-3 text-xs text-neutral-500">
                      <span>{t.segmentCount} segments</span>
                      <span className="uppercase">{t.ext.replace(".", "")}</span>
                      {t.mediaFile && <span className="text-neutral-600">· has audio</span>}
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-neutral-600">{relativeTime(t.modifiedMs)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
