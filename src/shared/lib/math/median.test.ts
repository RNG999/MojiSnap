import { describe, expect, it } from "vitest";
import { median } from "./median";

describe("median", () => {
  it("computes upper-middle median without mutating input and uses fallback for empty or zero", () => {
    const input = [30, 10, 20];
    expect(median(input, 99)).toBe(20);
    expect(input).toEqual([30, 10, 20]);
    expect(median([], 99)).toBe(99);
    expect(median([0, 0, 0], 15)).toBe(15);
  });
});
