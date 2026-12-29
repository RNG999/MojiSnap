import { describe, expect, it } from "vitest";
import { just, nothing } from "./maybe";
import { isValidRect } from "./rect";
import {
  clampRatio,
  ONE_RATIO,
  toNonEmptyText,
  toSafeImageDataUrl,
  ZERO_RATIO,
} from "./refinement";

describe("refinement types", () => {
  it("clamps ratios safely", () => {
    expect(clampRatio(-1)).toBe(ZERO_RATIO);
    expect(clampRatio(Number.NaN)).toBe(ZERO_RATIO);
    expect(clampRatio(0.42)).toBe(0.42);
    expect(clampRatio(2)).toBe(ONE_RATIO);
  });

  it("validates non-empty text, safe image data URLs, and rects", () => {
    expect(toNonEmptyText("   ")).toEqual(nothing());
    expect(toNonEmptyText("  hi  ")).toEqual(just("hi"));

    expect(toSafeImageDataUrl("data:image/png;base64,AAAA")).toBe("data:image/png;base64,AAAA");
    expect(toSafeImageDataUrl("data:text/html;base64,AAAA")).toBe("");
    expect(toSafeImageDataUrl("javascript:alert(1)")).toBe("");

    expect(isValidRect({ x: 0, y: 0, width: 10, height: 20 })).toBe(true);
    expect(isValidRect({ x: 0, y: 0, width: 0, height: 20 })).toBe(false);
    expect(isValidRect(undefined)).toBe(false);
  });
});
