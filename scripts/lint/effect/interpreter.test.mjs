import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkInterpreterBoundary } from "./interpreter.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const model = (code) => checkInterpreterBoundary([parse("src/entities/x/model/a.ts", code)]);

describe("effect/interpreter.mjs", () => {
  it("catches unauthorized interpret and startProgram calls", () => {
    const badInterp = parse("src/entities/x/model/b.ts", "interpretAsync(p, h);");
    const badProgram = parse("src/entities/x/model/p.ts", "startProgram(cfg);");
    const goodProgram = parse("src/app/entrypoints/background/index.ts", "startProgram(cfg);");

    expect(checkInterpreterBoundary([badInterp]).length).toBeGreaterThan(0);
    expect(checkInterpreterBoundary([badProgram]).length).toBe(1);
    expect(checkInterpreterBoundary([goodProgram])).toEqual([]);
  });

  it("catches a reference that is not a call, and ignores names that are not reads", () => {
    for (const code of [
      "const go = interpretAsync; go(p, h);",
      "run(startProgram);",
      "const table = { run: interpretAsync };",
      "const table = { interpretAsync };",
      "export const go = (p) => interpretAsync(p, h);",
      "obj[interpretAsync];",
    ]) {
      expect(model(code), code).toHaveLength(1);
    }
    for (const code of [
      'import { interpretAsync } from "../../../shared/model";',
      'export { interpretAsync, startProgram } from "./effect";',
      "export function interpretAsync() {}",
      "runner.interpretAsync(p, h); const o = { interpretAsync: 1 };",
    ]) {
      expect(model(code), code).toEqual([]);
    }
  });

  it("reports interpretSync too", () => {
    const code = "interpretSync(program, handlers);";
    const errors = checkInterpreterBoundary([parse("src/entities/x/model/a.ts", code)]);
    expect(
      errors.some((error) => error.includes("using interpretSync is")),
      `${code} -> ${errors}`,
    ).toBe(true);
  });
});
