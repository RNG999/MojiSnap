import { describe, expect, it } from "vitest";
import { parseToml } from "./toml.mjs";

const parse = (text) => parseToml(text, "x.toml");

describe("shared/toml.mjs parseToml", () => {
  it("reads arrays of tables with strings and string arrays on one or several lines", () => {
    const text = [
      "# comment",
      "[[allow]]",
      'what = ["a", "b"]',
      'reason = "r1" # trailing comment',
      "",
      "[[allow]]",
      "what = [",
      '  "c",',
      "",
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

  it("reads a plain table, top-level keys, CRLF line ends and a file without a final newline", () => {
    expect(parse('title = "t"\r\n[options]\r\nname_1 = "n"\r\nkey-2 = []')).toEqual({
      title: "t",
      options: { name_1: "n", "key-2": [] },
    });
    expect(parse("")).toEqual({});
    expect(parse("\n\n# only a comment")).toEqual({});
  });

  it("keeps commas, brackets, hashes and escapes that sit inside a string", () => {
    const text =
      '[[allow]]\nwhat = ["a, b", "/[\\\\s,]+/u", "x # y", "say \\"hi\\"", "]", "\\u3042"]\nreason = "r # not a comment"';
    expect(parse(text).allow[0]).toEqual({
      what: ["a, b", "/[\\s,]+/u", "x # y", 'say "hi"', "]", "あ"],
      reason: "r # not a comment",
    });
    const multiline = '[[allow]]\nwhat = [\n  "a]",\n  "b, c"\n]\nreason = "r"';
    expect(parse(multiline).allow[0].what).toEqual(["a]", "b, c"]);
  });

  it("reports the line of the mistake", () => {
    expect(() => parse('[[allow]]\nwhat = ["a"]\nreason = 1')).toThrow("x.toml:3:");
    expect(() => parse('[[allow]]\nwhat = [\n  "a",\n  b,\n]')).toThrow("x.toml:4:");
    expect(() => parse("\n\n{ }")).toThrow("x.toml:3: unsupported TOML: { }");
  });

  it("rejects malformed arrays", () => {
    for (const [text, expected] of [
      ['a = ["x" "y"]', "expected ',' or ']', found \"y\""],
      ['a = ["x",, "y"]', "expected a string, found ,"],
      ['a = [, "x"]', "expected a string, found ,"],
      ["a = [1, 2]", "expected a string, found 1"],
      ['a = ["x", b]', "expected a string, found b"],
      ['a = ["x", ["y"]]', "expected a string, found ["],
      ['a = ["x",', "expected a string, found the end of the line"],
      ['a = ["x"', "expected ',' or ']', found the end of the line"],
      ['a = ["x]"', "expected ',' or ']', found the end of the line"],
    ]) {
      expect(() => parse(text), text).toThrow(expected);
    }
  });

  it("rejects anything left on a line after a complete statement", () => {
    for (const [text, expected] of [
      ['a = ["x"] "y"', 'expected the end of the line, found "y"'],
      ['a = ["x"], ["y"]', "expected the end of the line, found ,"],
      ['a = "x" "y"', 'expected the end of the line, found "y"'],
      ['a = "x" b = "y"', "expected the end of the line, found b"],
      ["[[allow]] x", "expected the end of the line, found x"],
      ['[[allow]] what = ["a"]', "expected the end of the line, found what"],
    ]) {
      expect(() => parse(text), text).toThrow(expected);
    }
  });

  it("rejects malformed keys, values and headers", () => {
    for (const [text, expected] of [
      ["a", "expected '=', found the end of the line"],
      ["a =", "expected a string or an array of strings, found the end of the line"],
      ["a = b", "expected a string or an array of strings, found b"],
      ["a = =", "expected a string or an array of strings, found ="],
      ['= "x"', "expected a key or a table header, found ="],
      ['"a" = "x"', 'expected a key or a table header, found "a"'],
      [', "x"', "expected a key or a table header, found ,"],
      ["]", "expected a key or a table header, found ]"],
      ["[]", "expected a table name, found ]"],
      ['["a"]', 'expected a table name, found "a"'],
      ["[a", "expected ']', found the end of the line"],
      ["[[a]", "expected ']]', found the end of the line"],
      ["[ [a]]", "'[[' must be written without a space"],
      ["[[a] ]", "']]' must be written without a space"],
    ]) {
      expect(() => parse(text), text).toThrow(expected);
    }
  });

  it("rejects a key or a table that is defined twice", () => {
    expect(() => parse('a = "x"\na = "y"')).toThrow('x.toml:2: duplicate key "a"');
    expect(() => parse('[[t]]\na = "x"\na = "y"')).toThrow('duplicate key "a"');
    expect(() => parse("[t]\n[t]")).toThrow("x.toml:2: table [t] is defined twice");
    expect(() => parse("[t]\n[[t]]")).toThrow("[t] and [[t]] cannot be mixed");
    expect(() => parse("[[t]]\n[t]")).toThrow("[t] and [[t]] cannot be mixed");
    expect(parse('[[t]]\na = "x"\n[[t]]\na = "y"')).toEqual({ t: [{ a: "x" }, { a: "y" }] });
  });

  it("rejects the TOML it does not read, instead of guessing", () => {
    for (const [text, expected] of [
      ["a = 'literal'", "unsupported TOML: 'literal'"],
      ['a = """multi"""', 'expected the end of the line, found "multi"'],
      ['a.b = "x"', 'unsupported TOML: .b = "x"'],
      ['a = { b = "x" }', 'unsupported TOML: { b = "x" }'],
      ["a = true", "expected a string or an array of strings, found true"],
      ["a = 1.5", "unsupported TOML: .5"],
      ['a = "x\\q"', 'invalid TOML string "x\\q"'],
      ['a = "unterminated', 'unsupported TOML: "unterminated'],
      ['a = "line\nbreak"', 'unsupported TOML: "line'],
    ]) {
      expect(() => parse(text), text).toThrow(expected);
    }
  });
});
