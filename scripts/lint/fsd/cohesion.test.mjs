import { describe, expect, it } from "vitest";
import { parseSource } from "../shared/ast.mjs";
import { checkModuleCohesion } from "./cohesion.mjs";

describe("fsd/cohesion.mjs", () => {
  it("detects LCOM4 > 1 disconnected function groups, passes cohesive modules", () => {
    const low = parseSource(
      "src/shared/lib/bag.ts",
      "export function alpha(x: number) { return x + 1; } export function beta(s: string) { return s.trim(); }",
    );
    const high = parseSource(
      "src/shared/lib/ok.ts",
      "function step(x: number) { return x + 1; } export function run(x: number) { return step(x) * 2; }",
    );
    expect(checkModuleCohesion([low]).length).toBe(1);
    expect(checkModuleCohesion([high])).toEqual([]);
  });
});
