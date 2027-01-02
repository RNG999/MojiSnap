import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { IMAGENET_MEAN, IMAGENET_STD } from "../../config/assets";
import { buildDeimTensorData } from "./tensor";

describe("buildDeimTensorData (PBT)", () => {
  it("puts each pixel's channel, normalised, at the pixel's place in that channel's plane", async () => {
    await fc.assert(
      fc.property(
        fc.uint8ClampedArray({ minLength: 4, maxLength: 256 }),
        fc.boolean(),
        fc.nat(),
        fc.constantFrom(0, 1, 2),
        (pixels, invertDark, pick, channel) => {
          const planeSize = Math.floor(pixels.length / 4);
          const rgba = pixels.subarray(0, planeSize * 4);
          const at = pick % planeSize;
          const raw = rgba[at * 4 + channel] ?? 0;
          const value = invertDark ? 255 - raw : raw;

          const tensor = buildDeimTensorData(rgba, planeSize, invertDark);

          expect(tensor).toHaveLength(3 * planeSize);
          expect(tensor[channel * planeSize + at]).toBe(
            Math.fround((value / 255 - IMAGENET_MEAN[channel]) / IMAGENET_STD[channel]),
          );
        },
      ),
    );
  });
});
