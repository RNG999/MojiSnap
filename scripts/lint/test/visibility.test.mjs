import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkTestVisibility } from "./visibility.mjs";

function parseFixture(rel, code) {
  const { program, comments } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program, comments };
}

const ENTRY = parseFixture(
  "src/app/entrypoints/x/index.ts",
  'import { run } from "../../../shared/lib/m";\nrun();',
);
const TEST = parseFixture("src/shared/lib/m.test.ts", 'import { helper } from "./m";\nhelper();');

const check = (moduleCode, tests = [TEST], entry = ENTRY) =>
  checkTestVisibility([entry, parseFixture("src/shared/lib/m.ts", moduleCode)], tests);

describe("test/visibility.mjs", () => {
  it("requires the mark on an export that only tests import", () => {
    const errors = check("export function helper() {}\nexport const run = () => helper();");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('"helper" is exported for tests only');
  });

  it("accepts the mark in the doc comment directly above the export", () => {
    for (const code of [
      "/** @visibleForTesting */\nexport function helper() {}\nexport const run = () => helper();",
      "/**\n * Helps.\n * @visibleForTesting\n */\nexport const helper = () => 1;\nexport const run = () => helper();",
    ]) {
      expect(check(code)).toEqual([]);
    }
  });

  it("ignores a mark that is not the doc comment of that export", () => {
    for (const code of [
      "// @visibleForTesting\nexport function helper() {}\nexport const run = () => helper();",
      "/* @visibleForTesting */\nexport function helper() {}\nexport const run = () => helper();",
      "/** @visibleForTestingOnly */\nexport function helper() {}\nexport const run = () => helper();",
      "/** @visibleForTesting */\nconst other = 1;\nexport function helper() { return other; }\nexport const run = () => helper();",
      "export function helper() {}\n/** @visibleForTesting */\nexport const run = () => helper();",
    ]) {
      expect(
        check(code).some((error) => error.includes('"helper" is exported for tests only')),
      ).toBe(true);
    }
  });

  it("rejects the mark once production code imports the name", () => {
    const errors = check("/** @visibleForTesting */\nexport const run = () => 1;", []);
    expect(errors).toEqual([
      'src/shared/lib/m.ts: "run" is marked @visibleForTesting but production code imports it',
    ]);
    const viaNamespace = parseFixture(
      "src/app/entrypoints/x/index.ts",
      'import * as m from "../../../shared/lib/m";\nm.run();',
    );
    expect(
      check("/** @visibleForTesting */\nexport const run = () => 1;", [], viaNamespace),
    ).toHaveLength(1);
  });

  it("rejects an export that nothing but tests runs", () => {
    for (const code of [
      "export function helper() {}\nexport const run = () => 1;",
      "/** @visibleForTesting */\nexport function helper() {}\nexport const run = () => 1;",
      "function helper() {}\nexport { helper };\nexport const run = () => 1;",
      "export const helper = () => 1;\nexport const run = (helper) => 1;".replace("(helper)", "()"),
    ]) {
      const errors = check(code);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('"helper" is used by tests only');
    }
  });

  it("leaves production exports, unused exports and entrypoints alone", () => {
    expect(check("export const run = () => 1;")).toEqual([]);
    expect(check("export const run = () => 1;\nexport const unused = 2;", [])).toEqual([]);
    const entryWithExport = parseFixture(
      "src/app/entrypoints/x/index.ts",
      'import { run } from "../../../shared/lib/m";\nexport const helper = run;',
    );
    const entryTest = parseFixture(
      "src/app/entrypoints/x/index.test.ts",
      'import { helper } from "./index";\nhelper();',
    );
    expect(check("export const run = () => 1;", [entryTest], entryWithExport)).toEqual([]);
  });
});
