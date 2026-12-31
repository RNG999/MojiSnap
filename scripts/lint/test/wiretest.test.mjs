import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkWireTestObligation } from "./wiretest.mjs";

const testFile = (code) => parseModule("src/entities/x/model/wire.test.ts", code);

describe("test/wiretest.mjs", () => {
  it("requires co-located test file for modules defining Wire", () => {
    const untestedWire = parseModule(
      "src/entities/x/model/untested.ts",
      "export const w = createWire({});",
    );
    expect(checkWireTestObligation([untestedWire], []).length).toBe(1);
  });

  it("sees a wire however it is defined", () => {
    for (const code of ["export const w = composeWire(a, b);", "export const w: Wire<A> = x;"]) {
      const errors = checkWireTestObligation([parseModule("src/entities/x/model/w.ts", code)], []);
      expect(
        errors.some((error) => error.includes("w.ts")),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("needs a test that imports the wire and checks something", () => {
    const wire = parseModule("src/entities/x/model/wire.ts", "export const w = createWire({});");
    expect(checkWireTestObligation([wire], [testFile("")])).toHaveLength(1);
    expect(checkWireTestObligation([wire], [testFile('import { w } from "./wire";')])).toHaveLength(
      1,
    );
    const real = 'import { w } from "./wire"; it("w", () => { expect(w).toBeDefined(); });';
    expect(checkWireTestObligation([wire], [testFile(real)])).toEqual([]);
    const laws = parseModule(
      "src/entities/x/model/wire.pbt.ts",
      'import * as fc from "fast-check"; import { w } from "./wire"; fc.assert(fc.property(arb, (a) => w(a)));',
    );
    expect(checkWireTestObligation([wire], [laws])).toEqual([]);
  });
});
