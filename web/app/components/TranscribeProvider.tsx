"use client";

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";

export type TranscribeStatus = "idle" | "running" | "done" | "error";
export type TranscribeErrorKind = "youtube" | "network" | "binary" | "generic";

interface TranscribeContextValue {
  status: TranscribeStatus;
  /** Human label for the job in flight, e.g. a filename or URL. */
  label: string | null;
  /** Progress log lines streamed from the server. */
  lines: string[];
  error: string | null;
  errorKind: TranscribeErrorKind | null;
  /** Base name of the finished transcript, for linking to the viewer. */
  doneBase: string | null;
  busy: boolean;
  start: (body: FormData, label: string) => void;
  retry: () => void;
  dismiss: () => void;
}

const TranscribeContext = createContext<TranscribeContextValue | null>(null);

export function useTranscribe(): TranscribeContextValue {
  const ctx = useContext(TranscribeContext);
  if (!ctx) throw new Error("useTranscribe must be used inside <TranscribeProvider>");
  return ctx;
}

export function TranscribeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  const [status, setStatus] = useState<TranscribeStatus>("idle");
  const [label, setLabel] = useState<string | null>(null);
  const [lines, setLines] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<TranscribeErrorKind | null>(null);
  const [doneBase, setDoneBase] = useState<string | null>(null);

  // Keep the last submission around so "Retry" can re-send it verbatim.
  const lastBody = useRef<FormData | null>(null);
  const lastLabel = useRef<string>("");
  // Guard against starting a second job while one is already in flight.
  const runningRef = useRef(false);

  const run = useCallback(
    async (body: FormData, jobLabel: string) => {
      if (runningRef.current) return;
      runningRef.current = true;
      lastBody.current = body;
      lastLabel.current = jobLabel;

      setStatus("running");
      setLabel(jobLabel);
      setLines([]);
      setError(null);
      setErrorKind(null);
      setDoneBase(null);

      const fail = (message: string, kind: TranscribeErrorKind = "generic") => {
        setStatus("error");
        setError(message);
        setErrorKind(kind);
      };

      let res: Response;
      try {
        res = await fetch("/api/transcribe", { method: "POST", body });
      } catch (e) {
        runningRef.current = false;
        fail(
          e instanceof Error ? e.message : "Could not reach the local server.",
          "network",
        );
        return;
      }

      if (!res.body) {
        runningRef.current = false;
        fail("The server returned no response stream.", "generic");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finishedBase: string | null = null;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";
          for (const evt of events) {
            const dataLine = evt.split("\n").find((l) => l.startsWith("data:"));
            if (!dataLine) continue;
            let payload: {
              type: string;
              message?: string;
              base?: string;
              kind?: TranscribeErrorKind;
            };
            try {
              payload = JSON.parse(dataLine.slice(5).trim());
            } catch {
              continue;
            }
            if (payload.type === "progress") {
              setLines((prev) => [...prev, payload.message ?? ""]);
            } else if (payload.type === "error") {
              runningRef.current = false;
              fail(payload.message ?? "Transcription failed.", payload.kind ?? "generic");
              return;
            } else if (payload.type === "done") {
              finishedBase = payload.base ?? null;
              setLines((prev) => [...prev, "Done."]);
            }
          }
        }
      } catch (e) {
        // The stream dropped mid-job (e.g. server restarted, hard reload).
        runningRef.current = false;
        fail(
          e instanceof Error ? e.message : "The connection was interrupted.",
          "network",
        );
        return;
      }

      runningRef.current = false;
      setStatus("done");
      setDoneBase(finishedBase);
      // Refresh the transcript list in the background; do NOT navigate, so the
      // user stays wherever they clicked to while the job ran.
      router.refresh();
    },
    [router],
  );

  const start = useCallback(
    (body: FormData, jobLabel: string) => {
      void run(body, jobLabel);
    },
    [run],
  );

  const retry = useCallback(() => {
    if (lastBody.current) void run(lastBody.current, lastLabel.current);
  }, [run]);

  const dismiss = useCallback(() => {
    if (runningRef.current) return; // don't hide an active job
    setStatus("idle");
    setError(null);
    setErrorKind(null);
    setDoneBase(null);
    setLines([]);
    setLabel(null);
  }, []);

  return (
    <TranscribeContext.Provider
      value={{
        status,
        label,
        lines,
        error,
        errorKind,
        doneBase,
        busy: status === "running",
        start,
        retry,
        dismiss,
      }}
    >
      {children}
    </TranscribeContext.Provider>
  );
}
