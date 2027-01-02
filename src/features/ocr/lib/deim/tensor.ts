import { IMAGENET_MEAN, IMAGENET_STD } from "../../config/assets";

const CHANNELS = [0, 1, 2] as const;

/**
 * RGBA pixels to the detector's input: the three colour planes one after another, each value
 * normalised by the ImageNet mean and deviation of its channel. A dark page is inverted first.
 */
export function buildDeimTensorData(
  rgba: Uint8ClampedArray,
  planeSize: number,
  invertDark: boolean,
): Float32Array {
  const tensorData = new Float32Array(CHANNELS.length * planeSize);
  for (let i = 0; i < planeSize; i++) {
    for (const channel of CHANNELS) {
      const raw = rgba[i * 4 + channel] ?? 0;
      const value = invertDark ? 255 - raw : raw;
      tensorData[channel * planeSize + i] =
        (value / 255 - IMAGENET_MEAN[channel]) / IMAGENET_STD[channel];
    }
  }
  return tensorData;
}
