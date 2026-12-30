import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkImportContainment } from "./containment.mjs";

const check = (code, rel = "src/shared/lib/a.ts") =>
  checkImportContainment([
    { rel, program: parseSync(rel, code, { sourceType: "module" }).program },
  ]);

describe("soundness/containment.mjs", () => {
  it("rejects every import form that leaves src/", () => {
    for (const code of [
      'import { x } from "../../../ext/evil";',
      'import type { X } from "../../../ext/evil";',
      'import "../../../ext/evil";',
      'export { x } from "../../../ext/evil";',
      'export * from "../../../ext/evil";',
      'void import("../../../ext/evil");',
      "void import(`../../../ext/evil`);",
      'type X = import("../../../ext/evil").X;',
      'import { x } from "../../../src-evil/a";',
      'import { x } from "/ext/evil";',
      'import { x } from "file:///ext/evil.ts";',
    ]) {
      expect(check(code), code).toHaveLength(1);
    }
  });

  it("rejects targets that cannot be decided statically", () => {
    expect(check("void import(target);")[0]).toContain("must be a static string");
    expect(check("void import(`../${name}`);")[0]).toContain("must be a static string");
    expect(check('import.meta.glob("../../../ext/*.ts");')[0]).toContain("must be a static string");
  });

  it("allows packages, imports within src/, and local exports", () => {
    expect(
      check(`
        import React from "react";
        import { a } from "../../features/ocr";
        import { b } from "./b";
        import { c } from ".";
        export { a, b, c };
        export const d = 1;
      `),
    ).toEqual([]);
  });
});
