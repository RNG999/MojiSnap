import { describe, expect, it } from "vitest";
import { isString } from "./string";

describe("isString", () => {
  it("isString accepts strings only", () => {
    expect(isString("")).toBe(true);
    expect(isString(1)).toBe(false);
    expect(isString(undefined)).toBe(false);
  });
});
