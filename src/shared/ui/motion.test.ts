import { describe, expect, it } from "vitest";
import { animation, MOTION_DURATION, MOTION_EASE, transitions } from "./motion";

describe("motion helpers", () => {
  it("formats single and multiple typed transition specs using motion tokens", () => {
    expect(transitions([["opacity", "fast"]])).toBe(
      `opacity ${MOTION_DURATION.fast} ${MOTION_EASE.base}`,
    );

    expect(
      transitions([
        ["opacity", "base", "out"],
        ["transform", "slow", "out"],
      ]),
    ).toBe(
      `opacity ${MOTION_DURATION.base} ${MOTION_EASE.out}, transform ${MOTION_DURATION.slow} ${MOTION_EASE.out}`,
    );
  });

  it("formats one-shot and infinite animations using motion tokens", () => {
    expect(animation("fadeIn", "fast")).toBe(`fadeIn ${MOTION_DURATION.fast} ${MOTION_EASE.out}`);
    expect(animation("spin", "spin", "linear", "infinite")).toBe(
      `spin ${MOTION_DURATION.spin} ${MOTION_EASE.linear} infinite`,
    );
  });
});
