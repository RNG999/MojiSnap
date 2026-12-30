import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkWireTestObligation } from "./wiretest.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const testFile = (code) => parse("src/entities/x/model/wire.test.ts", code);

describe("test/wiretest.mjs", () => {
  it("requires co-located test file for modules defining Wire", () => {
    const untestedWire = parse(
      "src/entities/x/model/untested.ts",
      "export const w = createWire({});",
    );
    expect(checkWireTestObligation([untestedWire], []).length).toBe(1);
  });

  it("sees a wire however it is defined", () => {
    for (const code of ["export const w = composeWire(a, b);", "export const w: Wire<A> = x;"]) {
      const errors = checkWireTestObligation([parse("src/entities/x/model/w.ts", code)], []);
      expect(
        errors.some((error) => error.includes("w.ts")),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("needs a test that imports the wire and checks something", () => {
    const wire = parse("src/entities/x/model/wire.ts", "export const w = createWire({});");
    expect(checkWireTestObligation([wire], [testFile("")])).toHaveLength(1);
    expect(checkWireTestObligation([wire], [testFile('import { w } from "./wire";')])).toHaveLength(
      1,
    );
    const real = 'import { w } from "./wire"; it("w", () => { expect(w).toBeDefined(); });';
    expect(checkWireTestObligation([wire], [testFile(real)])).toEqual([]);
    const laws = parse(
      "src/entities/x/model/wire.pbt.ts",
      'import { w } from "./wire"; fc.assert(fc.property(arb, (a) => w(a)));',
    );
    expect(checkWireTestObligation([wire], [laws])).toEqual([]);
  });
});
