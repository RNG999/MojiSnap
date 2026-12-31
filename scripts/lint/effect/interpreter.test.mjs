import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkInterpreterBoundary } from "./interpreter.mjs";

const model = (code) => checkInterpreterBoundary([parseModule("src/entities/x/model/a.ts", code)]);

describe("effect/interpreter.mjs", () => {
  it("catches unauthorized interpret and startProgram calls", () => {
    const badInterp = parseModule("src/entities/x/model/b.ts", "interpretAsync(p, h);");
    const badProgram = parseModule("src/entities/x/model/p.ts", "startProgram(cfg);");
    const goodProgram = parseModule(
      "src/app/entrypoints/background/index.ts",
      "startProgram(cfg);",
    );
    const startErrors = checkInterpreterBoundary([goodProgram]).filter((error) =>
      error.includes("using startProgram"),
    );

    expect(checkInterpreterBoundary([badInterp]).length).toBeGreaterThan(0);
    expect(checkInterpreterBoundary([badProgram]).length).toBe(1);
    expect(startErrors).toEqual([]);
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
    const errors = checkInterpreterBoundary([parseModule("src/entities/x/model/a.ts", code)]);
    expect(
      errors.some((error) => error.includes("using interpretSync is")),
      `${code} -> ${errors}`,
    ).toBe(true);
  });

  it("treats what uses an interpreter as one, through any number of steps", () => {
    const wrapper = parseModule(
      "src/shared/api/x.ts",
      [
        "const go = (p) => interpretAsync(p, h);",
        "export function runAll(ps) { return ps.map(go); }",
        "export const table = { run: (p) => runAll([p]) };",
        "export const { first } = table;",
        "const quiet = 1;",
        "export { quiet };",
      ].join("\n"),
    );
    const caller = (code) =>
      checkInterpreterBoundary([wrapper, parseModule("src/entities/x/model/a.ts", code)]).filter(
        (error) => error.startsWith("src/entities/"),
      );

    expect(caller("runAll(programs);")).toEqual([
      "src/entities/x/model/a.ts: using runAll is only allowed where effect/interpreter.toml lists it (it runs programs: it uses go)",
    ]);
    expect(caller("table.run(p);")).toHaveLength(1);
    expect(caller("first(p);")).toHaveLength(1);
    expect(caller("const go = 1; use(go); use(quiet);")).toEqual([]);
    expect(caller("export const again = () => runAll([]);\nagain();")).toHaveLength(1);
  });

  it("does not report a wrapper inside the file that defines it", () => {
    const errors = checkInterpreterBoundary([
      parseModule(
        "src/entities/x/model/a.ts",
        "const go = (p) => interpretAsync(p, h);\nexport const run = (p) => go(p);\nrun(1);",
      ),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("using interpretAsync is");
  });
});
