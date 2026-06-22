import { pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";
import type { ProgressCallback, Segment } from "./types.js";

/** Whisper sample rate. Audio fed to {@link transcribeAudio} must be 16 kHz. */
export const SAMPLE_RATE = 16000;

/** Default on-device model: small, English-only, fast. */
export const DEFAULT_MODEL = "onnx-community/whisper-base.en";

export interface TranscribeOptions {
  /** HuggingFace model id (ONNX). Defaults to {@link DEFAULT_MODEL}. */
  model?: string;
  /** Window size in seconds passed to the pipeline. Default 30. */
  chunkLengthS?: number;
  /** Overlap in seconds between windows. Default 5. */
  strideLengthS?: number;
  /** Progress messages (model download %, "Transcribing…"). */
  onProgress?: ProgressCallback;
}

/** Shape of a single timestamped chunk returned by the ASR pipeline. */
interface PipelineChunk {
  timestamp: [number, number | null];
  text: string;
}

interface PipelineOutput {
  text: string;
  chunks?: PipelineChunk[];
}

// Cache pipelines by model id so repeated calls in one process reuse the model.
const pipelineCache = new Map<string, Promise<AutomaticSpeechRecognitionPipeline>>();

function getPipeline(
  model: string,
  onProgress?: ProgressCallback,
): Promise<AutomaticSpeechRecognitionPipeline> {
  let existing = pipelineCache.get(model);
  if (!existing) {
    let lastPct = -1;
    existing = pipeline("automatic-speech-recognition", model, {
      progress_callback: (info: unknown) => {
        const p = info as { status?: string; progress?: number; file?: string };
        if (p.status === "progress" && typeof p.progress === "number") {
          const pct = Math.floor(p.progress);
          if (pct !== lastPct && pct % 5 === 0) {
            lastPct = pct;
            onProgress?.(`Downloading model ${p.file ?? ""} ${pct}%`);
          }
        } else if (p.status === "ready") {
          onProgress?.("Model ready.");
        }
      },
    }) as Promise<AutomaticSpeechRecognitionPipeline>;
    pipelineCache.set(model, existing);
  }
  return existing;
}

/**
 * Transcribe mono 16 kHz f32 PCM audio fully on-device with Whisper.
 * Returns timestamped {@link Segment}s.
 *
 * Chunks whose end timestamp is null (the pipeline sometimes omits the final
 * boundary) fall back to the next chunk's start, or to total audio length.
 */
export async function transcribeAudio(
  audio: Float32Array,
  options: TranscribeOptions = {},
): Promise<Segment[]> {
  const {
    model = DEFAULT_MODEL,
    chunkLengthS = 30,
    strideLengthS = 5,
    onProgress,
  } = options;

  const transcriber = await getPipeline(model, onProgress);

  onProgress?.("Transcribing…");
  const result = (await transcriber(audio, {
    return_timestamps: true,
    chunk_length_s: chunkLengthS,
    stride_length_s: strideLengthS,
  })) as PipelineOutput | PipelineOutput[];

  const output = Array.isArray(result) ? result[0] : result;
  const totalSeconds = audio.length / SAMPLE_RATE;

  if (!output) return [];

  if (!output.chunks || output.chunks.length === 0) {
    const text = output.text.trim();
    return text ? [{ start: 0, end: totalSeconds, text }] : [];
  }

  return mapChunks(output.chunks, totalSeconds);
}

/** Convert pipeline chunks to segments, resolving null end timestamps. */
export function mapChunks(chunks: PipelineChunk[], totalSeconds: number): Segment[] {
  const segments: Segment[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]!;
    const text = chunk.text.trim();
    if (text.length === 0) continue;

    const start = chunk.timestamp[0] ?? 0;
    let end = chunk.timestamp[1];
    if (end === null || end === undefined) {
      const next = chunks[i + 1];
      end = next?.timestamp[0] ?? totalSeconds;
    }

    segments.push({ start, end: Math.max(end, start), text });
  }

  return segments;
}
