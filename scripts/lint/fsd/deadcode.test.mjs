import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkReachableModules } from "./deadcode.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("fsd/deadcode.mjs", () => {
  it("detects unreachable modules (even through barrels) and unused exported values", () => {
    const entry = parse(
      "src/app/entrypoints/main.ts",
      'import { used } from "../../shared/lib"; export const main = used;',
    );
    const barrel = parse(
      "src/shared/lib/index.ts",
      'export { used } from "./used"; export { dead } from "./orphan";',
    );
    const usedMod = parse(
      "src/shared/lib/used.ts",
      "export const used = 1; export const unusedConst = 2;",
    );
    const orphan = parse("src/shared/lib/orphan.ts", "export const dead = 3;");
    const errs = checkReachableModules([entry, barrel, usedMod, orphan]);
    expect(errs.some((e) => e.includes("orphan.ts"))).toBe(true);
    expect(errs.some((e) => e.includes('unused exported value "unusedConst"'))).toBe(true);
  });

  it("does not count type-only exports as values", () => {
    const errors = checkReachableModules(
      [
        parse("src/app/entrypoints/x/index.ts", 'import { v } from "../../../shared/lib/m";\nv();'),
        parse(
          "src/shared/lib/m.ts",
          "type A = 1; type B = 2; export const v = () => 1; export type { A }; export { type B };",
        ),
      ],
      [],
    );
    expect(errors).toEqual([]);
  });
});
