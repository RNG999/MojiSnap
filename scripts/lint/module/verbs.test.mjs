import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkFunctionVerbs } from "./verbs.mjs";

function errorsOf(code) {
  return checkFunctionVerbs([parseModule("src/features/x/lib/a.ts", code)]);
}

describe("module/verbs.mjs", () => {
  it("reports a function named make… or resolve…, declared or bound to a const", () => {
    for (const code of [
      "function makeBox() { return 1; }",
      "const makeBox = () => 1;",
      "export function resolveThreadCount(): number { return 1; }",
      "const resolveText = function () { return ''; };",
    ]) {
      expect(errorsOf(code).length, code).toBe(1);
    }
  });

  it("reports a get… that waits for its result", () => {
    for (const code of [
      "async function getBytes() { return 1; }",
      "function getBytes(): Promise<number> { return load(); }",
      "const getBytes = async () => 1;",
    ]) {
      const errors = errorsOf(code);
      expect(errors.length, code).toBe(1);
      expect(errors[0]).toContain("load");
    }
  });

  it("accepts the verbs that say what is done, and words that only begin alike", () => {
    const code = [
      "function createBox() { return 1; }",
      "function getCharset(): readonly string[] { return []; }",
      "async function loadBytes() { return 1; }",
      "function decideThreadCount() { return 1; }",
      "function makeshift() { return 1; }",
      "const resolved = 1;",
    ].join("\n");
    expect(errorsOf(code)).toEqual([]);
  });
});
