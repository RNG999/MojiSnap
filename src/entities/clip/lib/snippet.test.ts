import { describe, expect, it } from "vitest";
import { formatSnippetParts } from "./snippet";

describe("formatSnippetParts", () => {
  it("formats short and truncated snippets", () => {
    expect(formatSnippetParts("短いテキスト")).toEqual({
      kind: "full",
      text: "短いテキスト",
    });
    const long = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほ";
    const parts = formatSnippetParts(long);
    expect(parts.kind).toBe("truncated");
    if (parts.kind === "truncated") {
      expect(Array.from(parts.head)).toHaveLength(13);
      expect(Array.from(parts.tail)).toHaveLength(10);
    }
  });
});
