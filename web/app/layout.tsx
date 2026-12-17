import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { TranscribeProvider } from "./components/TranscribeProvider";
import { TranscribeStatusBar } from "./components/TranscribeStatusBar";

export const metadata: Metadata = {
  title: "yt-transcribe",
  description: "View and download local transcripts produced by yt-transcribe.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <TranscribeProvider>
          <div className="mx-auto flex min-h-screen max-w-5xl flex-col px-5">
            <header className="flex items-center justify-between border-b border-neutral-800 py-5">
              <Link href="/" className="flex items-baseline gap-2">
                <span className="text-lg font-semibold tracking-tight">yt-transcribe</span>
                <span className="text-xs text-neutral-500">local transcript viewer</span>
              </Link>
              <a
                href="https://github.com/yt-dlp/yt-dlp"
                className="text-xs text-neutral-500 hover:text-neutral-300"
              >
                on-device · no API keys
              </a>
            </header>
            <main className="flex-1 py-8">{children}</main>
            <footer className="border-t border-neutral-800 py-5 text-xs text-neutral-600">
              Transcripts read from <code className="text-neutral-400">media/</code> · Whisper runs fully on this machine.
            </footer>
          </div>
          <TranscribeStatusBar />
        </TranscribeProvider>
      </body>
    </html>
  );
}
