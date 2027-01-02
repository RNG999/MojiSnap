import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoThrow } from "./throw.mjs";

describe("algebra/throw.mjs", () => {
  it("catches a throw statement", () => {
    expect(checkNoThrow([parseModule("src/a.ts", 'throw new Error("x");')]).length).toBe(1);
  });

  it("catches a rejection, which is a throw met at the await", () => {
    const rejecting = [
      'export const f = () => Promise.reject(new Error("x"));',
      "export const f = () => new Promise((resolve, reject) => reject(1));",
      "export const f = (executor) => new Promise(executor);",
    ];
    for (const code of rejecting) {
      expect(checkNoThrow([parseModule("src/a.ts", code)]), code).toHaveLength(1);
    }
    const resolving = [
      "export const f = () => Promise.resolve(1);",
      "export const f = () => new Promise((resolve) => resolve(1));",
      "export const f = (o) => o.reject(1);",
    ];
    for (const code of resolving) {
      expect(checkNoThrow([parseModule("src/a.ts", code)]), code).toEqual([]);
    }
  });
});
