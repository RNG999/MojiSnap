import { describe, expect, it } from "vitest";
import { sanitizeOcrText } from "./sanitize";

describe("sanitizeOcrText", () => {
  it("keeps standard Japanese, ASCII, LF, and TAB", () => {
    expect(sanitizeOcrText("こんにちは\nHello\tWorld 123!")).toBe("こんにちは\nHello\tWorld 123!");
  });

  it("normalizes CRLF and CR to LF", () => {
    expect(sanitizeOcrText("a\r\nb\rc")).toBe("a\nb\nc");
  });

  it("strips C0 and C1 control characters except LF and TAB", () => {
    expect(
      sanitizeOcrText("A\u0000\u0007\u0008\u000b\u000c\u000e\u001b\u001f\u007f\u0085\u009fB"),
    ).toBe("AB");
  });

  it("strips Trojan Source BiDi controls, zero-width chars, and BOM", () => {
    expect(
      sanitizeOcrText(
        "\ufeffsafe\u061c\u200b\u200c\u200d\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2060\u2066\u2069text",
      ),
    ).toBe("safetext");
  });
});
