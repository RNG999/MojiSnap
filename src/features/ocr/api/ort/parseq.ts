import { just, nothing, type Maybe } from "../../../../shared/model";
import { PARSEQ_LABELS } from "../../config/assets";
import { cropLineCanvas, getCtx2d, type CanvasEnv } from "../image/canvas";
import { decodeParseqLogits } from "../../lib/parseq/decoder";
import { buildParseqTensorData } from "../../lib/parseq/tensor";
import type {
  DetectedBox,
  ParseqModelKey,
  ParseqPrediction,
  ProgressCallback,
} from "../../model/types";
import type { FetchResourceEnv } from "../cache/opfs";
import { getCharset } from "../cache/vocab";
import { createOrtTensor, extractInputHW, loadSession } from "./session";

const PARSEQ_FALLBACK_WIDTH: Record<ParseqModelKey, number> = {
  parseq30: 256,
  parseq50: 384,
  parseq100: 768,
};

interface ScratchCanvas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
}

let scratch: Maybe<ScratchCanvas> = nothing();

function getScratchCtx(inW: number, inH: number, env: CanvasEnv): CanvasRenderingContext2D {
  let current: ScratchCanvas;
  if (scratch.kind === "nothing") {
    const canvas = env.document.createElement("canvas");
    current = { canvas, ctx: getCtx2d(canvas, true) };
    scratch = just(current);
  } else {
    current = scratch.value;
  }
  const { canvas, ctx } = current;
  if (canvas.width !== inW || canvas.height !== inH) {
    canvas.width = inW;
    canvas.height = inH;
  }
  return ctx;
}

export async function runParseqInference(params: {
  readonly sourceCanvas: HTMLCanvasElement;
  readonly modelKey: ParseqModelKey;
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly pad: number;
  readonly invertDark: boolean;
  readonly normalizeContrast: boolean;
  readonly onProgress: ProgressCallback;
  readonly fetchEnv: FetchResourceEnv;
  readonly canvasEnv: CanvasEnv;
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
    canvasEnv,
  } = params;
  const lineCanvas = cropLineCanvas(sourceCanvas, box, isVertical, pad, canvasEnv);
  const session = await loadSession(modelKey, PARSEQ_LABELS[modelKey], onProgress, fetchEnv);
  const { h: inH, w: inW } = extractInputHW(session, 24, PARSEQ_FALLBACK_WIDTH[modelKey]);

  const ctx = getScratchCtx(inW, inH, canvasEnv);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(lineCanvas, 0, 0, inW, inH);

  const rgba = ctx.getImageData(0, 0, inW, inH).data;
  const tensorData = buildParseqTensorData(rgba, inW * inH, invertDark, normalizeContrast);

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  if (!inputName || !outputName) {
    throw new Error("PARSeq モデルの入出力定義が不正です");
  }
  const outputs = await session.run({
    [inputName]: createOrtTensor("float32", tensorData, [1, 3, inH, inW]),
  });

  const outTensor = outputs[outputName];
  if (!outTensor || !(outTensor.data instanceof Float32Array)) {
    throw new Error("PARSeq モデルの推論出力を取得できませんでした");
  }
  const logits = outTensor.data;
  const dims = outTensor.dims;
  const seqLen = dims[dims.length - 2] ?? 0;
  const vocabSize = dims[dims.length - 1] ?? 0;
  return decodeParseqLogits(logits, seqLen, vocabSize, getCharset());
}
