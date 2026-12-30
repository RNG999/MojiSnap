import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkHandlerBoundary } from "./boundary.mjs";

const importer = (code) => parseModule("src/features/y/model/use.ts", code);

describe("handler boundary", () => {
  const handler = parseModule("src/features/x/api/run.ts", "export const run = () => 1;");
  const pureLib = parseModule("src/features/x/lib/calc.ts", "export const calc = () => 1;");
  const check = (barrelCode, importCode) =>
    checkHandlerBoundary([
      handler,
      pureLib,
      parseModule("src/features/x/index.ts", barrelCode),
      importer(importCode),
    ]);

  it("follows a named re-export, a renamed one, export * and export * as", () => {
    for (const [barrel, use] of [
      ['export { run } from "./api/run";', 'import { run } from "../../x";'],
      ['export { run as go } from "./api/run";', 'import { go } from "../../x";'],
      ['export * from "./api/run";', 'import { run } from "../../x";'],
      ['export * as handlers from "./api/run";', 'import { handlers } from "../../x";'],
      ['export { run } from "./api/run";', 'import * as x from "../../x";'],
      ['export { run } from "./api/run";', 'import type { run } from "../../x";'],
    ]) {
      expect(check(barrel, use), `${barrel} / ${use}`).toHaveLength(1);
    }
  });

  it("counts a re-export from a non-handler file as a dependency", () => {
    for (const code of [
      'export * from "../../x/api/run";',
      'export { run } from "../../x/api/run";',
      'export { run } from "../../x";',
      'export * from "../../x";',
    ]) {
      expect(check('export { run } from "./api/run";', code), code).toHaveLength(1);
    }
    expect(check('export { calc } from "./lib/calc";', 'export { calc } from "../../x";')).toEqual(
      [],
    );
  });

  it("accepts a name the barrel takes from a non-handler file", () => {
    const barrel = 'export { run } from "./api/run"; export { calc } from "./lib/calc";';
    expect(check(barrel, 'import { calc } from "../../x";')).toEqual([]);
    expect(check('export * from "./lib/calc";', 'import { calc } from "../../x";')).toEqual([]);
  });

  it("stops on re-export cycles", () => {
    const errors = checkHandlerBoundary([
      parseModule("src/features/x/index.ts", 'export * from "./other";'),
      parseModule("src/features/x/other.ts", 'export * from "./index";'),
      importer('import { calc } from "../../x";'),
    ]);
    expect(errors).toEqual([]);
  });
});

describe("handler boundary: barrels", () => {
  it("catches a pure layer importing from api/", () => {
    const badBoundary = parseModule("src/entities/x/model/c.ts", 'import { x } from "../api/x";');
    expect(checkHandlerBoundary([badBoundary]).length).toBeGreaterThan(0);
  });

  it("lets a barrel forward handlers, since its importers are checked", () => {
    const errors = checkHandlerBoundary([
      parseModule("src/features/x/api/run.ts", "export const run = () => 1;"),
      parseModule("src/features/x/index.ts", 'export * from "./api/run";'),
    ]);
    expect(errors).toEqual([]);
  });
});
