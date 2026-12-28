import { PARSEQ_LABELS } from "../config/assets";
import { cropLineCanvas, getCtx2d } from "../lib/line-image";
import { decodeParseqLogits } from "../lib/parseq-decoder";
import { buildParseqTensorData } from "../lib/parseq-tensor";
import type { DetectedBox, ParseqModelKey, ParseqPrediction, ProgressCb } from "../model/types";
import { getCharset } from "./config-store";
import type { FetchResourceEnv } from "./model-cache";
import { createOrtTensor, extractInputHW, getSession } from "./ort-session";

const PARSEQ_FALLBACK_WIDTH: Record<ParseqModelKey, number> = {
  parseq30: 256,
  parseq50: 384,
  parseq100: 768,
};

let scratchCanvas: HTMLCanvasElement | null = null;
let scratchCtx: CanvasRenderingContext2D | null = null;

function getScratchCtx(inW: number, inH: number): CanvasRenderingContext2D {
  if (!scratchCanvas || !scratchCtx) {
    scratchCanvas = document.createElement("canvas");
    scratchCtx = getCtx2d(scratchCanvas, true);
  }
  if (scratchCanvas.width !== inW || scratchCanvas.height !== inH) {
    scratchCanvas.width = inW;
    scratchCanvas.height = inH;
  }
  return scratchCtx;
}

export async function runParseqInference(params: {
  readonly sourceCanvas: HTMLCanvasElement;
  readonly modelKey: ParseqModelKey;
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly pad: number;
  readonly invertDark: boolean;
  readonly normalizeContrast: boolean;
  readonly onProgress?: ProgressCb;
  readonly fetchEnv?: FetchResourceEnv;
}): Promise<ParseqPrediction> {
  const {
    sourceCanvas,
    modelKey,
    box,
    isVertical,
    pad,
    invertDark,
    normalizeContrast,
    onProgress,
    fetchEnv,
  } = params;
  const lineCanvas = cropLineCanvas(sourceCanvas, box, isVertical, pad);
  const session = await getSession(modelKey, PARSEQ_LABELS[modelKey], onProgress, fetchEnv);
  const { h: inH, w: inW } = extractInputHW(session, 24, PARSEQ_FALLBACK_WIDTH[modelKey]);

  const ctx = getScratchCtx(inW, inH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(lineCanvas, 0, 0, inW, inH);

  const rgba = ctx.getImageData(0, 0, inW, inH).data;
  const tensorData = buildParseqTensorData(rgba, inW * inH, invertDark, normalizeContrast);

  const inputName = session.inputNames[0];
  const outputs = await session.run({
    [inputName]: createOrtTensor("float32", tensorData, [1, 3, inH, inW]),
  });

  const outTensor = outputs[session.outputNames[0]];
  const logits = outTensor.data as Float32Array;
  const dims = outTensor.dims;
  return decodeParseqLogits(logits, dims[dims.length - 2], dims[dims.length - 1], getCharset());
}
