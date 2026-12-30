import { describe, expect, it } from "vitest";
import { isLiteral } from "./literal";

describe("isLiteral", () => {
  it("isLiteral accepts exactly the expected value", () => {
    const toOffscreen = isLiteral("offscreen");
    expect(toOffscreen("offscreen")).toBe(true);
    expect(toOffscreen("background")).toBe(false);
    expect(toOffscreen(undefined)).toBe(false);
  });
});
