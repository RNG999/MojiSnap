import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkWiringBoundary } from "./wiring.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("effect/wiring.mjs", () => {
  it("catches Freer tree construction and raw wiring in api/entrypoints, allows in model/", () => {
    const badApi = parse("src/entities/x/api/h.ts", 'const p = perform({ kind: "Ping" });');
    const badSubst = parse("src/entities/x/api/w.ts", "const p = subst(w, m);");
    const badCompose = parse("src/app/entrypoints/x/i.ts", "const w = composeWire(a, b);");
    const goodModel = parse(
      "src/entities/x/model/p.ts",
      'const p = subst(w, perform({ kind: "Ping" }));',
    );

    expect(checkWiringBoundary([badApi]).length).toBeGreaterThan(0);
    expect(checkWiringBoundary([badSubst]).length).toBeGreaterThan(0);
    expect(checkWiringBoundary([badCompose]).length).toBeGreaterThan(0);
    expect(checkWiringBoundary([goodModel])).toEqual([]);
  });

  it("reports every combinator it matches on when the shell calls it", () => {
    for (const name of ["pure", "flatMap", "createWire", "ocrPerform"]) {
      const code = `const e = ${name}(x);`;
      const errors = checkWiringBoundary([parse("src/app/api/x.ts", code)]);
      expect(
        errors.some((error) => error.includes(`"${name}()"`)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });
});
