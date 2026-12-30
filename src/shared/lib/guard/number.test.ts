import { describe, expect, it } from "vitest";
import { isFiniteNumber } from "./number";

describe("isFiniteNumber", () => {
  it("isFiniteNumber rejects NaN, infinities and numeric strings", () => {
    expect(isFiniteNumber(0)).toBe(true);
    expect(isFiniteNumber(Number.NaN)).toBe(false);
    expect(isFiniteNumber(Number.POSITIVE_INFINITY)).toBe(false);
    expect(isFiniteNumber("1")).toBe(false);
  });
});
