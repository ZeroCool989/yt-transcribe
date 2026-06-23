#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { Command, CommanderError, InvalidArgumentError } from "commander";
import { transcribeFile, transcribeVideo } from "./index.js";
import { render } from "./format.js";
import { DEFAULT_MODEL } from "./transcribe.js";
import { MissingBinaryError } from "./proc.js";
import { OUTPUT_FORMATS, type OutputFormat } from "./types.js";

interface CliOptions {
  format: OutputFormat;
  output?: string;
  language: string;
  model: string;
  forceWhisper: boolean;
  chunk: number;
  cookiesFromBrowser?: string;
  cookies?: string;
  file?: string;
}

function parseFormat(value: string): OutputFormat {
  if ((OUTPUT_FORMATS as readonly string[]).includes(value)) {
    return value as OutputFormat;
  }
  throw new InvalidArgumentError(`Format must be one of: ${OUTPUT_FORMATS.join(", ")}.`);
}

function parseChunk(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) {
    throw new InvalidArgumentError("Chunk length must be a positive number of seconds.");
  }
  return n;
}

function log(message: string): void {
  process.stderr.write(`${message}\n`);
}

async function main(): Promise<void> {
  const program = new Command();

  program
    .name("yt-transcribe")
    .description(
      "Transcribe a YouTube video. Uses existing captions when available, " +
        "otherwise transcribes the audio locally with Whisper (fully on-device). " +
        "Pass --file to transcribe an already-downloaded audio/video file instead.",
    )
    .argument("[url|videoId]", "YouTube URL or 11-character video id (omit when using --file)")
    .option("-f, --format <txt|srt|vtt|json>", "output format", parseFormat, "txt")
    .option("-o, --output <file>", "write transcript to a file instead of stdout")
    .option("-l, --language <code>", "caption language code", "en")
    .option("-m, --model <id>", "Whisper model id", DEFAULT_MODEL)
    .option("--force-whisper", "ignore captions and always run local ASR", false)
    .option("--chunk <seconds>", "Whisper chunk length in seconds", parseChunk, 30)
    .option(
      "--file <path>",
      "transcribe a local audio/video file with Whisper instead of a YouTube video",
    )
    .option(
      "--cookies-from-browser <browser>",
      "load YouTube cookies from a browser (e.g. chrome, safari, firefox) for gated videos",
    )
    .option("--cookies <file>", "load YouTube cookies from a Netscape-format cookies.txt file")
    .showHelpAfterError()
    .exitOverride()
    .action(async (input: string | undefined, opts: CliOptions) => {
      if (opts.file && input) {
        program.error("Pass either a YouTube URL/id or --file, not both.", {
          exitCode: 2,
          code: "commander.invalidArgument",
        });
      }
      if (!opts.file && !input) {
        program.error("Provide a YouTube URL/id, or --file <path> for a local file.", {
          exitCode: 2,
          code: "commander.invalidArgument",
        });
      }

      const result = opts.file
        ? await transcribeFile(opts.file, {
            language: opts.language,
            model: opts.model,
            chunkLengthS: opts.chunk,
            onProgress: log,
          })
        : await transcribeVideo(input!, {
            language: opts.language,
            model: opts.model,
            forceWhisper: opts.forceWhisper,
            chunkLengthS: opts.chunk,
            cookiesFromBrowser: opts.cookiesFromBrowser,
            cookiesFile: opts.cookies,
            onProgress: log,
          });

      if (result.segments.length === 0) {
        log("Warning: transcript is empty.");
      }

      const rendered = render(result, opts.format);
      if (opts.output) {
        await writeFile(opts.output, rendered.endsWith("\n") ? rendered : `${rendered}\n`, "utf8");
        log(`Wrote ${result.segments.length} segments to ${opts.output} (source: ${result.source}).`);
      } else {
        process.stdout.write(rendered.endsWith("\n") ? rendered : `${rendered}\n`);
      }
    });

  await program.parseAsync(process.argv);
}

main().catch((err: unknown) => {
  if (err instanceof MissingBinaryError) {
    log(err.message);
    process.exit(127);
  }
  if (err instanceof CommanderError) {
    // Help/version requests print their own output and exit cleanly.
    if (err.code === "commander.helpDisplayed" || err.code === "commander.version") {
      process.exit(0);
    }
    // Bad argument/option values (e.g. an unknown --format) → exit 2.
    if (
      err.code === "commander.invalidArgument" ||
      err.code === "commander.missingArgument" ||
      err.code === "commander.unknownOption" ||
      err.code === "commander.excessArguments" ||
      err.code === "commander.missingMandatoryOptionValue" ||
      err.code === "commander.optionMissingArgument"
    ) {
      process.exit(2);
    }
    process.exit(err.exitCode || 1);
  }
  log(err instanceof Error ? `Error: ${err.message}` : `Error: ${String(err)}`);
  process.exit(1);
});
