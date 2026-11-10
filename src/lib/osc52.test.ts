import { describe, expect, it } from "vitest";
import { decodeOsc52 } from "./osc52";

describe("decodeOsc52", () => {
  it("reads a clipboard set request", () => {
    expect(decodeOsc52("c;SGVsbG8=")).toBe("Hello");
  });

  it("decodes utf-8 text", () => {
    expect(decodeOsc52("c;aMOpbGxv")).toBe("héllo");
  });

  it("ignores clipboard read requests", () => {
    expect(decodeOsc52("c;?")).toBeNull();
    expect(decodeOsc52("?")).toBeNull();
  });

  it("ignores malformed payloads", () => {
    expect(decodeOsc52("c;not base64!!")).toBeNull();
    expect(decodeOsc52("")).toBeNull();
  });
});
