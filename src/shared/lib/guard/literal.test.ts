import { describe, expect, it } from "vitest";
import { isLiteral } from "./literal";

describe("isLiteral", () => {
  it("isLiteral accepts exactly the expected value", () => {
    const toOffscreen = isLiteral("offscreen");
    expect(toOffscreen("offscreen")).toBe(true);
    expect(toOffscreen("background")).toBe(false);
    expect(toOffscreen(undefined)).toBe(false);
  });

  it("isLiteral accepts each of several values and nothing else", () => {
    const isWritingMode = isLiteral("h", "v");
    expect(isWritingMode("h")).toBe(true);
    expect(isWritingMode("v")).toBe(true);
    expect(isWritingMode("auto")).toBe(false);
    expect(isWritingMode(0)).toBe(false);
  });

  it("isLiteral accepts nothing when it is given no value", () => {
    expect(isLiteral()("h")).toBe(false);
  });
});
