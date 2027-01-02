import { afterEach, describe, expect, it, vi } from "vitest";
import { nothing } from "../../../../shared/model";
import type { DetectedBox } from "../../model/types";
import { createScratchCanvases, type CanvasEnv } from "./canvas";
import { hasVisibleCanvasContrast, hasVisibleContrast } from "./visibility";

let activeRgba: Uint8ClampedArray = new Uint8ClampedArray(32 * 32 * 4);
const drawImageSpy = vi.fn();

const sampleCtx = {
  clearRect() {},
  drawImage: drawImageSpy,
  getImageData: () => ({ data: activeRgba }),
};
const env: CanvasEnv = {
  document: {
    createElement: vi.fn().mockReturnValue({ width: 32, height: 32, getContext: () => sampleCtx }),
  },
  scratch: createScratchCanvases(),
};

function installMockCanvas(rgba: Uint8ClampedArray) {
  activeRgba = rgba;
}

function createRgba(bg: number, fg: number, fgRatio: number): Uint8ClampedArray {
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

/** Node has no canvas: the stand-in for the source is what a stand-in document creates. */
const dummyCanvas: HTMLCanvasElement = vi.fn().mockReturnValue({ width: 200, height: 40 })();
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
  className: nothing(),
  firstModel: nothing(),
};

afterEach(() => {
  activeRgba = new Uint8ClampedArray(32 * 32 * 4);
  drawImageSpy.mockClear();
});

describe("visibility", () => {
  it("enforces exact contrast threshold (17 rejected, 18 accepted)", () => {
    installMockCanvas(createRgba(255, 255, 0));
    expect(hasVisibleContrast(dummyCanvas, box, env)).toBe(false);

    installMockCanvas(createRgba(255, 238, 0.2)); // diff = 17 < 18
    expect(hasVisibleContrast(dummyCanvas, box, env)).toBe(false);

    installMockCanvas(createRgba(255, 237, 0.2)); // diff = 18 >= 18
    expect(hasVisibleContrast(dummyCanvas, box, env)).toBe(true);

    installMockCanvas(createRgba(255, 160, 0.2));
    expect(hasVisibleCanvasContrast(dummyCanvas, env)).toBe(true);
  });

  it("clamps negative and oversized coordinates and rejects out-of-bounds x or y boxes", () => {
    installMockCanvas(createRgba(255, 0, 0.5));
    expect(
      hasVisibleContrast(
        dummyCanvas,
        {
          ...box,
          x1: -10.4,
          y1: -5.2,
          x2: 250.3,
          y2: 60.8,
        },
        env,
      ),
    ).toBe(true);
    expect(drawImageSpy).toHaveBeenCalledWith(dummyCanvas, 0, 0, 200, 40, 0, 0, 32, 32);

    expect(hasVisibleContrast(dummyCanvas, { ...box, x1: 250, x2: 260 }, env)).toBe(false);
    expect(hasVisibleContrast(dummyCanvas, { ...box, y1: 50, y2: 60 }, env)).toBe(false);
  });
});
