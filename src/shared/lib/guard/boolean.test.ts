import { describe, expect, it } from "vitest";
import { isBoolean } from "./boolean";

describe("isBoolean", () => {
  it("isBoolean accepts true and false only", () => {
    expect(isBoolean(true)).toBe(true);
    expect(isBoolean(false)).toBe(true);
    expect(isBoolean(0)).toBe(false);
    expect(isBoolean("true")).toBe(false);
    expect(isBoolean(undefined)).toBe(false);
  });
});
