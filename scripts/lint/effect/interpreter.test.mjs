import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkInterpreterBoundary } from "./interpreter.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("effect/interpreter.mjs", () => {
  it("catches unauthorized interpret and startProgram calls", () => {
    const badInterp = parse("src/entities/x/model/b.ts", "interpretAsync(p, h);");
    const badProgram = parse("src/entities/x/model/p.ts", "startProgram(cfg);");
    const goodProgram = parse("src/app/entrypoints/background/index.ts", "startProgram(cfg);");

    expect(checkInterpreterBoundary([badInterp]).length).toBeGreaterThan(0);
    expect(checkInterpreterBoundary([badProgram]).length).toBe(1);
    expect(checkInterpreterBoundary([goodProgram])).toEqual([]);
  });

  it("reports interpretSync too", () => {
    const code = "interpretSync(program, handlers);";
    const errors = checkInterpreterBoundary([parse("src/entities/x/model/a.ts", code)]);
    expect(
      errors.some((error) => error.includes("interpretSync()")),
      `${code} -> ${errors}`,
    ).toBe(true);
  });
});
