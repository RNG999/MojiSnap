import { describe, expect, it } from "vitest";
import { isArray } from "./array";

describe("isArray", () => {
  it("accepts arrays and nothing else", () => {
    expect(isArray([])).toBe(true);
    expect(isArray([1, "a"])).toBe(true);
    expect(isArray({ length: 0 })).toBe(false);
    expect(isArray("ab")).toBe(false);
    expect(isArray(undefined)).toBe(false);
  });
});
