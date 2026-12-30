import { describe, expect, it } from "vitest";
import { just, nothing } from "./maybe";
import { isNonEmptyRect } from "./rect";
import { clampRatio, toNonEmptyText, toSafeImageDataUrl, ZERO_RATIO } from "./refinement";

describe("refinement types", () => {
  it("clamps ratios safely", () => {
    expect(clampRatio(-1)).toBe(ZERO_RATIO);
    expect(clampRatio(Number.NaN)).toBe(ZERO_RATIO);
    expect(clampRatio(0.42)).toBe(0.42);
    expect(clampRatio(2)).toBe(1);
  });

  it("validates non-empty text, safe image data URLs, and rects", () => {
    expect(toNonEmptyText("   ")).toEqual(nothing());
    expect(toNonEmptyText("  hi  ")).toEqual(just("hi"));

    expect(toSafeImageDataUrl("data:image/png;base64,AAAA")).toEqual(
      just("data:image/png;base64,AAAA"),
    );
    expect(toSafeImageDataUrl("data:text/html;base64,AAAA")).toEqual(nothing());
    expect(toSafeImageDataUrl("javascript:alert(1)")).toEqual(nothing());
    expect(toSafeImageDataUrl("")).toEqual(nothing());
    expect(toSafeImageDataUrl(`data:image/png;base64,${"A".repeat(2 * 1024 * 1024)}`)).toEqual(
      nothing(),
    );
    expect(toSafeImageDataUrl(just("data:image/png;base64,AAAA"))).toEqual(nothing());

    expect(isNonEmptyRect({ x: 0, y: 0, width: 10, height: 20 })).toBe(true);
    expect(isNonEmptyRect({ x: 0, y: 0, width: 0, height: 20 })).toBe(false);
    expect(isNonEmptyRect(undefined)).toBe(false);
  });
});
