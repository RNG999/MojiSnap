import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkUpdateTestObligation } from "./updatetest.mjs";

const source = (code) => parseModule("src/app/model/foo/update.ts", code);
const pbt = (code) => parseModule("src/app/model/foo/update.pbt.ts", code);

const UPDATE = "export function updateFoo(m: S, msg: M): Transition<S, C> { return [m, []]; }";
const ARROW = "export const updateFoo = (m: S, msg: M): Transition<S, C> => [m, []];";
const REAL_PBT =
  'import { updateFoo } from "./update"; fc.assert(fc.property(arb, (m) => updateFoo(m)));';

describe("test/updatetest.mjs", () => {
  it("requires co-located .pbt.ts for modules defining update transitions", () => {
    const untested = parseModule(
      "src/app/model/untested/update.ts",
      "export function updateFoo(m: S, msg: M): Transition<S, C> { return [m, []]; }",
    );
    expect(checkUpdateTestObligation([untested], []).length).toBe(1);
  });

  it("sees updates written as arrow functions", () => {
    expect(checkUpdateTestObligation([source(ARROW)], [])).toHaveLength(1);
    expect(checkUpdateTestObligation([source(ARROW)], [pbt(REAL_PBT)])).toEqual([]);
  });

  it("a file that does not test the module does not count", () => {
    for (const code of [
      "",
      'import { updateFoo } from "./update";',
      "fc.assert(fc.property(arb, () => true));",
      'import type { updateFoo } from "./update"; fc.assert(fc.property(arb, () => true));',
      'import { other } from "./other"; fc.assert(fc.property(arb, () => true));',
    ]) {
      expect(checkUpdateTestObligation([source(UPDATE)], [pbt(code)]), code).toHaveLength(1);
    }
    const elsewhere = parseModule("src/app/model/bar/update.pbt.ts", REAL_PBT);
    expect(checkUpdateTestObligation([source(UPDATE)], [elsewhere])).toHaveLength(1);
  });
});
