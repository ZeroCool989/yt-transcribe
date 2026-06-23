import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The transcription library spawns ffmpeg/yt-dlp and loads ONNX Whisper via
  // @huggingface/transformers (native onnxruntime). These must NOT be bundled
  // by Next — keep them as real Node requires at runtime.
  serverExternalPackages: ["yt-transcribe", "@huggingface/transformers", "onnxruntime-node"],
  // This app lives in web/ alongside the CLI package; pin the tracing root so
  // Next doesn't warn about the two lockfiles.
  outputFileTracingRoot: __dirname,
};

export default nextConfig;
