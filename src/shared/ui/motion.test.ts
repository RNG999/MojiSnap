import { describe, expect, it } from "vitest";
import { animation, transitions } from "./motion";

describe("motion helpers", () => {
  it("formats single and multiple typed transition specs using motion tokens", () => {
    expect(transitions([["opacity", "fast"]])).toBe("opacity 0.14s ease");

    expect(
      transitions([
        ["opacity", "base", "out"],
        ["transform", "slow", "out"],
      ]),
    ).toBe(
      "opacity 0.18s cubic-bezier(0.22, 1, 0.36, 1), transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)",
    );
  });

  it("formats one-shot and infinite animations using motion tokens", () => {
    expect(animation("fadeIn", "fast")).toBe("fadeIn 0.14s cubic-bezier(0.22, 1, 0.36, 1)");
    expect(animation("spin", "spin", "linear", "infinite")).toBe("spin 1.2s linear infinite");
  });
});
