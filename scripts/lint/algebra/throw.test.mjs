import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoThrow } from "./throw.mjs";

describe("algebra/throw.mjs", () => {
  it("catches a throw statement", () => {
    expect(checkNoThrow([parseModule("src/a.ts", 'throw new Error("x");')]).length).toBe(1);
  });
});
