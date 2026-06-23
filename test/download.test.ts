import { describe, expect, it } from "vitest";
import { cookieArgs } from "../src/download.js";

describe("cookieArgs", () => {
  it("returns no args when nothing is set", () => {
    expect(cookieArgs()).toEqual([]);
    expect(cookieArgs({})).toEqual([]);
  });

  it("emits --cookies-from-browser", () => {
    expect(cookieArgs({ cookiesFromBrowser: "chrome" })).toEqual([
      "--cookies-from-browser",
      "chrome",
    ]);
  });

  it("emits --cookies for a cookies.txt file", () => {
    expect(cookieArgs({ cookiesFile: "/tmp/cookies.txt" })).toEqual([
      "--cookies",
      "/tmp/cookies.txt",
    ]);
  });

  it("emits both when both are set", () => {
    expect(cookieArgs({ cookiesFromBrowser: "firefox", cookiesFile: "c.txt" })).toEqual([
      "--cookies-from-browser",
      "firefox",
      "--cookies",
      "c.txt",
    ]);
  });
});
