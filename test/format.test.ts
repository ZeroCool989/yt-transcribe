import { describe, expect, it } from "vitest";
import {
  formatTimestamp,
  toSrt,
  toTxt,
  toVtt,
} from "../src/format.js";
import { extractVideoId } from "../src/download.js";
import { parseVtt, parseTimestamp, stripInlineTags } from "../src/vtt.js";
import type { TranscriptResult } from "../src/types.js";

const sample: TranscriptResult = {
  videoId: "dQw4w9WgXcQ",
  source: "captions",
  language: "en",
  segments: [
    { start: 0, end: 2.5, text: "Hello world" },
    { start: 2.5, end: 5, text: "Second line" },
  ],
};

describe("formatTimestamp", () => {
  it("formats with comma separator (SRT)", () => {
    expect(formatTimestamp(0, ",")).toBe("00:00:00,000");
    expect(formatTimestamp(3661.5, ",")).toBe("01:01:01,500");
  });

  it("formats with dot separator (VTT)", () => {
    expect(formatTimestamp(0, ".")).toBe("00:00:00.000");
    expect(formatTimestamp(75.25, ".")).toBe("00:01:15.250");
  });

  it("defaults to comma", () => {
    expect(formatTimestamp(1.234)).toBe("00:00:01,234");
  });

  it("clamps negative and NaN to zero", () => {
    expect(formatTimestamp(-5, ",")).toBe("00:00:00,000");
    expect(formatTimestamp(Number.NaN, ".")).toBe("00:00:00.000");
    expect(formatTimestamp(Number.POSITIVE_INFINITY)).toBe("00:00:00,000");
  });

  it("rounds milliseconds", () => {
    expect(formatTimestamp(1.9999, ",")).toBe("00:00:02,000");
  });
});

describe("toTxt", () => {
  it("joins cleaned text by newline", () => {
    expect(toTxt(sample)).toBe("Hello world\nSecond line");
  });
});

describe("toSrt", () => {
  it("emits numbered cues with comma timestamps", () => {
    const srt = toSrt(sample);
    expect(srt).toContain("1\n00:00:00,000 --> 00:00:02,500\nHello world");
    expect(srt).toContain("2\n00:00:02,500 --> 00:00:05,000\nSecond line");
  });
});

describe("toVtt", () => {
  it("starts with the WEBVTT header and dot timestamps", () => {
    const vtt = toVtt(sample);
    expect(vtt.startsWith("WEBVTT\n\n")).toBe(true);
    expect(vtt).toContain("00:00:00.000 --> 00:00:02.500\nHello world");
  });
});

describe("extractVideoId", () => {
  it("accepts a full watch URL", () => {
    expect(extractVideoId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts youtu.be short links", () => {
    expect(extractVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts /embed/ URLs", () => {
    expect(extractVideoId("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts /shorts/ URLs", () => {
    expect(extractVideoId("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts extra query params and m./music. hosts", () => {
    expect(extractVideoId("https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=42s")).toBe("dQw4w9WgXcQ");
    expect(extractVideoId("https://music.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("accepts a bare 11-character id", () => {
    expect(extractVideoId("dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
  });

  it("throws on non-YouTube input", () => {
    expect(() => extractVideoId("https://example.com/watch?v=dQw4w9WgXcQ")).toThrow();
    expect(() => extractVideoId("not a url")).toThrow();
    expect(() => extractVideoId("tooShort")).toThrow();
  });
});

describe("stripInlineTags", () => {
  it("removes timing and style tags and collapses whitespace", () => {
    const input = "Hello <00:00:01.000><c> there</c>   world";
    expect(stripInlineTags(input)).toBe("Hello there world");
  });

  it("decodes common HTML entities", () => {
    expect(stripInlineTags("Tom &amp; Jerry &#39;99")).toBe("Tom & Jerry '99");
  });
});

describe("parseVtt", () => {
  it("parses cue blocks into timed segments and strips tags", () => {
    const vtt = [
      "WEBVTT",
      "",
      "00:00:00.000 --> 00:00:02.000",
      "<c>Hello</c> world",
      "",
      "00:00:02.000 --> 00:00:04.000",
      "Goodbye <00:00:03.000>now",
      "",
    ].join("\n");

    const segments = parseVtt(vtt);
    expect(segments).toEqual([
      { start: 0, end: 2, text: "Hello world" },
      { start: 2, end: 4, text: "Goodbye now" },
    ]);
  });

  it("collapses YouTube rolling-duplicate auto-caption lines", () => {
    const vtt = [
      "WEBVTT",
      "",
      "00:00:00.000 --> 00:00:01.000",
      "the quick",
      "",
      "00:00:01.000 --> 00:00:02.000",
      "the quick brown",
      "",
      "00:00:02.000 --> 00:00:03.000",
      "the quick brown fox",
      "",
    ].join("\n");

    const segments = parseVtt(vtt);
    expect(segments).toEqual([{ start: 0, end: 3, text: "the quick brown fox" }]);
  });

  it("parses MM:SS timestamps", () => {
    expect(parseTimestamp("01:30.500")).toBe(90.5);
    expect(parseTimestamp("00:00:02,250")).toBe(2.25);
  });

  it("returns an empty array for a header-only file", () => {
    expect(parseVtt("WEBVTT\n\n")).toEqual([]);
  });
});
