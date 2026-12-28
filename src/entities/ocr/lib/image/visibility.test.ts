import { afterEach, describe, expect, it } from "vitest";
import type { DetectedBox } from "../../model/types";
import { hasVisibleCanvasContrast, hasVisibleContrast, isVisibleBoxSize } from "./visibility";

let activeRgba: Uint8ClampedArray = new Uint8ClampedArray(32 * 32 * 4);

function installMockCanvas(rgba: Uint8ClampedArray) {
  activeRgba = rgba;
  if (!(globalThis as unknown as { document?: unknown }).document) {
    const ctx = {
      clearRect() {},
      drawImage() {},
      getImageData: () => ({ data: activeRgba }),
    };
    (globalThis as unknown as { document: unknown }).document = {
      createElement: () => ({
        width: 32,
        height: 32,
        getContext: () => ctx,
      }),
    };
  }
}

function makeRgba(bg: number, fg: number, fgRatio: number): Uint8ClampedArray {
  const pixels = 32 * 32;
  const fgCount = Math.floor(pixels * fgRatio);
  const data = new Uint8ClampedArray(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    const v = i < fgCount ? fg : bg;
    const p = i * 4;
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }
  return data;
}

const dummyCanvas = { width: 200, height: 40 } as HTMLCanvasElement;
const box: DetectedBox = {
  x1: 0,
  y1: 0,
  x2: 200,
  y2: 40,
  w: 200,
  h: 40,
  cx: 100,
  cy: 20,
  score: 0.9,
};

afterEach(() => {
  activeRgba = new Uint8ClampedArray(32 * 32 * 4);
});

describe("visibility", () => {
  it("rejects boxes thinner than 6px and accepts 6px or thicker", () => {
    expect(isVisibleBoxSize(100, 5)).toBe(false);
    expect(isVisibleBoxSize(5, 100)).toBe(false);
    expect(isVisibleBoxSize(6, 100)).toBe(true);
    expect(isVisibleBoxSize(100, 6)).toBe(true);
  });

  it("rejects blank and stealth low-contrast regions", () => {
    installMockCanvas(makeRgba(255, 255, 0));
    expect(hasVisibleContrast(dummyCanvas, box)).toBe(false);

    installMockCanvas(makeRgba(255, 240, 0.2));
    expect(hasVisibleContrast(dummyCanvas, box)).toBe(false);
  });

  it("accepts light gray and normal contrast regions", () => {
    installMockCanvas(makeRgba(255, 237, 0.2));
    expect(hasVisibleContrast(dummyCanvas, box)).toBe(true);

    installMockCanvas(makeRgba(255, 160, 0.2));
    expect(hasVisibleCanvasContrast(dummyCanvas)).toBe(true);
  });

  it("returns false for out-of-bounds empty box", () => {
    installMockCanvas(makeRgba(255, 0, 0.5));
    expect(
      hasVisibleContrast(dummyCanvas, {
        ...box,
        x1: 250,
        x2: 260,
      }),
    ).toBe(false);
  });
});
