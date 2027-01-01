import { just, nothing, type Maybe } from "../../../../shared/model";

interface LuminanceStretch {
  readonly low: number;
  readonly scale: number;
  readonly invertLocal: boolean;
}

const MIN_CONTRAST_RANGE = 18;

function findHistogramPercentile(hist: Uint32Array, targetCount: number): number {
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i] ?? 0;
    if (acc >= targetCount) {
      return i;
    }
  }
  return 255;
}

function computeLuminanceStretch(
  rgba: Uint8ClampedArray,
  pixelCount: number,
): Maybe<LuminanceStretch> {
  const hist = new Uint32Array(256);
  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    const lum = Math.round(
      0.299 * (rgba[p] ?? 0) + 0.587 * (rgba[p + 1] ?? 0) + 0.114 * (rgba[p + 2] ?? 0),
    );
    hist[lum] = (hist[lum] ?? 0) + 1;
  }

  const p2 = findHistogramPercentile(hist, Math.max(1, Math.floor(pixelCount * 0.02)));
  const p50 = findHistogramPercentile(hist, Math.max(1, Math.floor(pixelCount * 0.5)));
  const p98 = findHistogramPercentile(hist, Math.max(1, Math.floor(pixelCount * 0.98)));
  const range = p98 - p2;
  if (range < MIN_CONTRAST_RANGE) {
    return nothing();
  }

  return just({
    low: p2,
    scale: 255 / range,
    invertLocal: p50 < 115,
  });
}

function fillRawBgrTensor(
  rgba: Uint8ClampedArray,
  planeSize: number,
  invertDark: boolean,
): Float32Array {
  const tensorData = new Float32Array(3 * planeSize);
  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const rawB = rgba[p + 2] ?? 0;
    const rawG = rgba[p + 1] ?? 0;
    const rawR = rgba[p] ?? 0;
    const b = invertDark ? 255 - rawB : rawB;
    const g = invertDark ? 255 - rawG : rawG;
    const r = invertDark ? 255 - rawR : rawR;
    tensorData[i] = b / 127.5 - 1.0;
    tensorData[planeSize + i] = g / 127.5 - 1.0;
    tensorData[2 * planeSize + i] = r / 127.5 - 1.0;
  }
  return tensorData;
}

function fillStretchedTensor(
  rgba: Uint8ClampedArray,
  planeSize: number,
  stretch: LuminanceStretch,
): Float32Array {
  const tensorData = new Float32Array(3 * planeSize);
  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const lum = 0.299 * (rgba[p] ?? 0) + 0.587 * (rgba[p + 1] ?? 0) + 0.114 * (rgba[p + 2] ?? 0);
    const stretched = Math.max(0, Math.min(255, (lum - stretch.low) * stretch.scale));
    const val = stretch.invertLocal ? 255 - stretched : stretched;
    const norm = val / 127.5 - 1.0;
    tensorData[i] = norm;
    tensorData[planeSize + i] = norm;
    tensorData[2 * planeSize + i] = norm;
  }
  return tensorData;
}

export function buildParseqTensorData(
  rgba: Uint8ClampedArray,
  planeSize: number,
  invertDark: boolean,
  normalizeContrast: boolean,
): Float32Array {
  const stretch = normalizeContrast ? computeLuminanceStretch(rgba, planeSize) : nothing();
  return stretch.kind === "nothing"
    ? fillRawBgrTensor(rgba, planeSize, invertDark)
    : fillStretchedTensor(rgba, planeSize, stretch.value);
}
