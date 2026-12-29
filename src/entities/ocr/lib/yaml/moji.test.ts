import { describe, expect, it } from "vitest";
import { parseMojiYaml } from "./moji";

describe("parseMojiYaml", () => {
  it("parses double-quoted, single-quoted, unquoted, and CRLF charset_train values", () => {
    expect(parseMojiYaml('charset_train: "あいう"\r\nother: 1')).toEqual({
      ok: true,
      value: ["あ", "い", "う"],
    });
    expect(parseMojiYaml('charset_train: "a\\"b\\\\c"')).toEqual({
      ok: true,
      value: ["a", '"', "b", "\\", "c"],
    });
    // Invalid JSON escape inside double quotes falls back to manual unescape
    expect(parseMojiYaml('charset_train: "a\\q\\"b\\\\c"')).toEqual({
      ok: true,
      value: ["a", "\\", "q", '"', "b", "\\", "c"],
    });
    expect(parseMojiYaml("charset_train: 'a''b'")).toEqual({
      ok: true,
      value: ["a", "'", "b"],
    });
    expect(parseMojiYaml("charset_train: xyz\r\n")).toEqual({
      ok: true,
      value: ["x", "y", "z"],
    });
  });

  it("returns descriptive error when charset_train is missing", () => {
    expect(parseMojiYaml("no_charset_here: 1")).toEqual({
      ok: false,
      error: "NDLmoji.yaml から charset_train を読み取れませんでした",
    });
  });
});
