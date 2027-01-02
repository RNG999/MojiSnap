import type { AssetFailure } from "../../../../entities/ocr";
import { just, ok, type Result } from "../../../../shared/model";
import { MODEL_INPUT_SIZE, PARSEQ_LABELS } from "../../config/assets";
import { cropLineCanvas, getCtx2d, type CanvasEnv, type LineScratch } from "../image/canvas";
import { decodeParseqLogits } from "../../lib/parseq/decoder";
import { buildParseqTensorData } from "../../lib/parseq/tensor";
import type {
  DetectedBox,
  ParseqModelKey,
  ParseqPrediction,
  ProgressCallback,
} from "../../model/types";
import { getCharset, type VocabCache } from "../cache/vocab";
import { createOrtTensor, loadSession, type OrtSession, type SessionEnv } from "./session";

function getLineScratch(env: CanvasEnv): LineScratch {
  if (env.scratch.line.kind === "just") {
    return env.scratch.line.value;
  }
  const canvas = env.document.createElement("canvas");
  const made = { canvas, ctx: getCtx2d(canvas, true) };
  env.scratch.line = just(made);
  return made;
}

function getScratchCtx(inW: number, inH: number, env: CanvasEnv): CanvasRenderingContext2D {
  const { canvas, ctx } = getLineScratch(env);
  if (canvas.width !== inW || canvas.height !== inH) {
    canvas.width = inW;
    canvas.height = inH;
  }
  return ctx;
}

interface ParseqParams {
  readonly sourceCanvas: HTMLCanvasElement;
  readonly modelKey: ParseqModelKey;
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly pad: number;
  readonly invertDark: boolean;
  readonly normalizeContrast: boolean;
  readonly onProgress: ProgressCallback;
  readonly env: SessionEnv & CanvasEnv & { readonly vocab: VocabCache };
}

export async function runParseqInference(
  params: ParseqParams,
): Promise<Result<ParseqPrediction, AssetFailure>> {
  const { modelKey, onProgress, env } = params;
  const loaded = await loadSession(modelKey, PARSEQ_LABELS[modelKey], onProgress, env);
  return loaded.ok ? ok(await inferWith(loaded.value, params)) : loaded;
}

async function inferWith(session: OrtSession, params: ParseqParams): Promise<ParseqPrediction> {
  const { sourceCanvas, modelKey, box, isVertical, pad, invertDark, normalizeContrast, env } =
    params;
  const lineCanvas = cropLineCanvas(sourceCanvas, box, isVertical, pad, env);
  const { h: inH, w: inW } = MODEL_INPUT_SIZE[modelKey];

  const ctx = getScratchCtx(inW, inH, env);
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
    [inputName]: createOrtTensor(env.ort, "float32", tensorData, [1, 3, inH, inW]),
  });

  const outTensor = outputs[outputName];
  if (!outTensor || !(outTensor.data instanceof Float32Array)) {
    throw new Error("PARSeq モデルの推論出力を取得できませんでした");
  }
  const logits = outTensor.data;
  const dims = outTensor.dims;
  const seqLen = dims[dims.length - 2] ?? 0;
  const vocabSize = dims[dims.length - 1] ?? 0;
  return decodeParseqLogits(logits, seqLen, vocabSize, getCharset(env.vocab));
}
