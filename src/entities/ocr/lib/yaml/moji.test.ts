import { describe, expect, it } from "vitest";
import { parseMojiYaml } from "./moji";

describe("parseMojiYaml", () => {
  it("parses charset_train from NDLmoji.yaml", () => {
    expect(parseMojiYaml('charset_train: "あいう"')).toEqual({
      ok: true,
      value: ["あ", "い", "う"],
    });
    expect(parseMojiYaml("charset_train: 'abc'")).toEqual({
      ok: true,
      value: ["a", "b", "c"],
    });
    expect(parseMojiYaml("no_charset_here: 1").ok).toBe(false);
  });
});
