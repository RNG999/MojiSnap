import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkTypePredicates } from "./predicates.mjs";

const SOURCE = "src/features/x/model/a.ts";
const TEST = "src/features/x/model/a.test.ts";

function run(code, rel = SOURCE) {
  return checkTypePredicates([parseModule(rel, code)], []);
}

describe("soundness/predicates.mjs", () => {
  it("rejects a written type predicate, however the function is written", () => {
    const written = [
      "function f(x: unknown): x is string { return true; }",
      "const f = (x: unknown): x is string => true;",
      "const f = function (x: unknown): x is string { return true; };",
      "const o = { f(x: unknown): x is string { return true; } };",
      "class C { f(x: unknown): x is string { return true; } }",
      "function f(x: unknown): asserts x is string {}",
      "declare function f(x: unknown): x is string;",
      "xs.filter((x): x is string => true);",
    ];
    for (const code of written) {
      expect(run(code), code).toEqual([expect.stringContaining("written type predicate")]);
    }
  });

  it("rejects one in a test file too", () => {
    const code = "const forged = (x: unknown): x is string => true;";
    expect(checkTypePredicates([], [parseModule(TEST, code)]).length).toBe(1);
  });

  it("accepts an inferred predicate, and a predicate as the type of a guard that is passed in", () => {
    const accepted = [
      'const isString = (x: unknown) => typeof x === "string";',
      "function isMaybeOf<T>(isValue: (value: unknown) => value is T) { return isValue; }",
      "type Guard<T> = (value: unknown) => value is T;",
      "interface Guards { isString(value: unknown): value is string }",
    ];
    for (const code of accepted) {
      expect(run(code), code).toEqual([]);
    }
  });

  it("lets a file the .toml lists write one", () => {
    const code =
      "export function isRecord(x: unknown): x is Record<string, unknown> { return true; }";
    expect(run(code, "src/shared/lib/guard/record.ts")).toEqual([]);
  });
});
