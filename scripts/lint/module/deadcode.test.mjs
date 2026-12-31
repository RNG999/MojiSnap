import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkReachableModules } from "./deadcode.mjs";

describe("module/deadcode.mjs", () => {
  it("detects unreachable modules (even through barrels) and unused exported values", () => {
    const entry = parseModule(
      "src/app/entrypoints/main.ts",
      'import { used } from "../../shared/lib"; export const main = used;',
    );
    const barrel = parseModule(
      "src/shared/lib/index.ts",
      'export { used } from "./used"; export { dead } from "./orphan";',
    );
    const usedMod = parseModule(
      "src/shared/lib/used.ts",
      "export const used = 1; export const unusedConst = 2;",
    );
    const orphan = parseModule("src/shared/lib/orphan.ts", "export const dead = 3;");
    const errs = checkReachableModules([entry, barrel, usedMod, orphan]);
    expect(errs.some((e) => e.includes("orphan.ts"))).toBe(true);
    expect(errs.some((e) => e.includes('unused exported value "unusedConst"'))).toBe(true);
  });

  it("counts everything behind export * as a namespace as used", () => {
    const errors = checkReachableModules([
      parseModule(
        "src/app/entrypoints/main.ts",
        'import { tools } from "../../shared/lib"; tools.used();',
      ),
      parseModule("src/shared/lib/index.ts", 'export * as tools from "./tools";'),
      parseModule("src/shared/lib/tools.ts", "export const used = () => 1;"),
    ]);
    expect(errors).toEqual([]);
  });

  it("does not count type-only exports as values", () => {
    const errors = checkReachableModules(
      [
        parseModule(
          "src/app/entrypoints/x/index.ts",
          'import { v } from "../../../shared/lib/m";\nv();',
        ),
        parseModule(
          "src/shared/lib/m.ts",
          "type A = 1; type B = 2; export const v = () => 1; export type { A }; export { type B };",
        ),
      ],
      [],
    );
    expect(errors).toEqual([]);
  });
});
