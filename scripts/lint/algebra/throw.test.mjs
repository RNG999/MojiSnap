import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoThrow } from "./throw.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("algebra/throw.mjs", () => {
  it("catches a throw statement", () => {
    expect(checkNoThrow([parse("src/a.ts", 'throw new Error("x");')]).length).toBe(1);
  });
});
