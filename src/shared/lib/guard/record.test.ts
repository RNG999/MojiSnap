import { describe, expect, it } from "vitest";
import { isRecord } from "./record";

describe("isRecord", () => {
  it("accepts non-null plain objects and rejects primitives", () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord({})).toBe(true);
    expect(isRecord("str")).toBe(false);
    expect(isRecord(42)).toBe(false);
    expect(isRecord(undefined)).toBe(false);
  });
});
