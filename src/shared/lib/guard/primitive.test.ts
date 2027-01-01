import { describe, expect, it } from "vitest";
import { isPrimitive } from "./primitive";

describe("isPrimitive", () => {
  it("accepts what is neither an object nor a function", () => {
    for (const value of [
      "a",
      1,
      Number.NaN,
      1n,
      true,
      undefined,
      JSON.parse("null"),
      Symbol("s"),
    ]) {
      expect(isPrimitive(value)).toBe(true);
    }
    for (const value of [{}, [], () => 1, new Date(0), Object("a")]) {
      expect(isPrimitive(value)).toBe(false);
    }
  });
});
