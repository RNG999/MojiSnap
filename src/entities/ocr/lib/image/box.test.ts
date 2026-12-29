import { describe, expect, it } from "vitest";
import { isVisibleBoxSize } from "./box";

describe("isVisibleBoxSize", () => {
  it("rejects boxes thinner than 6px and accepts 6px or thicker", () => {
    expect(isVisibleBoxSize(100, 5)).toBe(false);
    expect(isVisibleBoxSize(5, 100)).toBe(false);
    expect(isVisibleBoxSize(6, 100)).toBe(true);
    expect(isVisibleBoxSize(100, 6)).toBe(true);
  });
});
