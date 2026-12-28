import { describe, expect, it } from "vitest";
import { formatSnippetParts } from "./snippet";

describe("formatSnippetParts", () => {
  it("formats short and truncated snippets", () => {
    expect(formatSnippetParts("短いテキスト")).toEqual({
      head: "短いテキスト",
      tail: "",
      truncated: false,
    });
    const long = "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほ";
    const parts = formatSnippetParts(long);
    expect(parts.truncated).toBe(true);
    expect(Array.from(parts.head)).toHaveLength(13);
    expect(Array.from(parts.tail)).toHaveLength(10);
  });
});
