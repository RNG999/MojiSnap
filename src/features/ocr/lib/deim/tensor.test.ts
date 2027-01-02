import { describe, expect, it } from "vitest";
import { buildDeimTensorData } from "./tensor";

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];
const normalised = (value: number, channel: number): number =>
  Math.fround((value / 255 - (MEAN[channel] ?? 0)) / (STD[channel] ?? 1));

describe("buildDeimTensorData", () => {
  it("lays the red, green and blue planes one after another, and leaves alpha out", () => {
    const rgba = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 0]);
    expect([...buildDeimTensorData(rgba, 2, false)]).toEqual([
      normalised(10, 0),
      normalised(40, 0),
      normalised(20, 1),
      normalised(50, 1),
      normalised(30, 2),
      normalised(60, 2),
    ]);
  });

  it("inverts each colour of a dark page before it is normalised", () => {
    const rgba = new Uint8ClampedArray([0, 100, 255, 255]);
    expect([...buildDeimTensorData(rgba, 1, true)]).toEqual([
      normalised(255, 0),
      normalised(155, 1),
      normalised(0, 2),
    ]);
  });

  it("reads a pixel that the buffer does not hold as black", () => {
    expect([...buildDeimTensorData(new Uint8ClampedArray(4), 2, false)]).toEqual([
      normalised(0, 0),
      normalised(0, 0),
      normalised(0, 1),
      normalised(0, 1),
      normalised(0, 2),
      normalised(0, 2),
    ]);
  });
});
