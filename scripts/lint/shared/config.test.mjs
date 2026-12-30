import { describe, expect, it } from "vitest";
import { parseToml } from "./config.mjs";

const parse = (text) => parseToml(text, "x.toml");

describe("shared/config.mjs parseToml", () => {
  it("reads arrays of tables with string arrays on one or several lines", () => {
    const text = [
      "# comment",
      "[[allow]]",
      'what = ["a", "b"]',
      'reason = "r1" # trailing comment',
      "",
      "[[allow]]",
      "what = [",
      '  "c",',
      '  "d", # comment',
      "]",
      'reason = "r2"',
    ].join("\n");
    expect(parse(text)).toEqual({
      allow: [
        { what: ["a", "b"], reason: "r1" },
        { what: ["c", "d"], reason: "r2" },
      ],
    });
  });

  it("keeps commas, brackets, hashes and escapes that sit inside a string", () => {
    const text =
      '[[allow]]\nwhat = ["a, b", "/[\\\\s,]+/u", "x # y", "say \\"hi\\"", "]"]\nreason = "r"';
    expect(parse(text).allow[0].what).toEqual(["a, b", "/[\\s,]+/u", "x # y", 'say "hi"', "]"]);
    const multiline = '[[allow]]\nwhat = [\n  "a]",\n  "b, c",\n]\nreason = "r"';
    expect(parse(multiline).allow[0].what).toEqual(["a]", "b, c"]);
  });

  it("reads an empty array", () => {
    expect(parse('[[allow]]\nwhat = []\nreason = "r"').allow[0].what).toEqual([]);
  });

  it("rejects array items that are not strings, and arrays that never close", () => {
    expect(() => parse("[[allow]]\nwhat = [1, 2]")).toThrow("unsupported TOML value");
    expect(() => parse('[[allow]]\nwhat = ["a", b]')).toThrow("unsupported TOML value");
    expect(() => parse('[[allow]]\nwhat = ["a",')).toThrow("missing closing ']'");
    expect(() => parse('[[allow]]\nwhat = ["a]"')).toThrow("missing closing ']'");
  });
});
