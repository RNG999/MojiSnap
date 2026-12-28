interface LuminanceStretch {
  readonly low: number;
  readonly scale: number;
  readonly invertLocal: boolean;
}

const MIN_CONTRAST_RANGE = 18;

function findHistogramPercentile(hist: Uint32Array, targetCount: number): number {
  let acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= targetCount) {
      return i;
    }
  }
  return 255;
}

function computeLuminanceStretch(
  rgba: Uint8ClampedArray,
  pixelCount: number,
): LuminanceStretch | undefined {
  const hist = new Uint32Array(256);
  for (let i = 0; i < pixelCount; i++) {
    const p = i * 4;
    const lum = Math.round(0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2]);
    hist[lum]++;
  }

  const p2 = findHistogramPercentile(hist, Math.max(1, Math.floor(pixelCount * 0.02)));
  const p50 = findHistogramPercentile(hist, Math.max(1, Math.floor(pixelCount * 0.5)));
  const p98 = findHistogramPercentile(hist, Math.max(1, Math.floor(pixelCount * 0.98)));
  const range = p98 - p2;
  if (range < MIN_CONTRAST_RANGE) {
    return undefined;
  }

  return {
    low: p2,
    scale: 255 / range,
    invertLocal: p50 < 115,
  };
}

export function buildParseqTensorData(
  rgba: Uint8ClampedArray,
  planeSize: number,
  invertDark: boolean,
  normalizeContrast: boolean,
): Float32Array {
  const tensorData = new Float32Array(3 * planeSize);
  const stretch = normalizeContrast ? computeLuminanceStretch(rgba, planeSize) : undefined;

  if (stretch) {
    for (let i = 0; i < planeSize; i++) {
      const p = i * 4;
      const lum = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
      const stretched = Math.max(0, Math.min(255, (lum - stretch.low) * stretch.scale));
      const val = stretch.invertLocal ? 255 - stretched : stretched;
      const norm = val / 127.5 - 1.0;
      tensorData[i] = norm;
      tensorData[planeSize + i] = norm;
      tensorData[2 * planeSize + i] = norm;
    }
    return tensorData;
  }

  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const b = invertDark ? 255 - rgba[p + 2] : rgba[p + 2];
    const g = invertDark ? 255 - rgba[p + 1] : rgba[p + 1];
    const r = invertDark ? 255 - rgba[p] : rgba[p];
    tensorData[i] = b / 127.5 - 1.0;
    tensorData[planeSize + i] = g / 127.5 - 1.0;
    tensorData[2 * planeSize + i] = r / 127.5 - 1.0;
  }
  return tensorData;
}
