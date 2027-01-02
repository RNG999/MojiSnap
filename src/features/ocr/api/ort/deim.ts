import {
  asDevicePx,
  fromMaybe,
  Maybe,
  ok,
  scaleDeviceToModel,
  type Result,
} from "../../../../shared/model";
import { MODEL_INPUT_SIZE } from "../../config/assets";
import { nms } from "../../lib/deim/nms";
import { buildDeimTensorData } from "../../lib/deim/tensor";
import { extractDetectedBoxes, pickDeimOutputs } from "../../lib/deim/outputs";
import type { DetectedBox, ProgressCallback } from "../../model/types";
import type { VocabCache } from "../cache/vocab";
import { getCtx2d, type CanvasEnv } from "../image/canvas";
import { hasVisibleContrast } from "../image/visibility";
import {
  createOrtTensor,
  loadSession,
  type OrtSession,
  type SessionEnv,
  type OrtTensor,
} from "./session";
import type { AssetFailure } from "../../../../entities/ocr";

const MAX_DETECTED_LINES = 200;

function buildDeimTensor(
  sourceCanvas: HTMLCanvasElement,
  inCanvas: HTMLCanvasElement,
  paddedSize: number,
  invertDark: boolean,
): Float32Array {
  const inW = inCanvas.width;
  const inH = inCanvas.height;
  const inCtx = getCtx2d(inCanvas, true);
  inCtx.fillStyle = invertDark ? "#000000" : "#ffffff";
  inCtx.fillRect(0, 0, inW, inH);
  inCtx.imageSmoothingEnabled = true;
  inCtx.imageSmoothingQuality = "high";
  const drawW = scaleDeviceToModel(asDevicePx(sourceCanvas.width), inW, paddedSize);
  const drawH = scaleDeviceToModel(asDevicePx(sourceCanvas.height), inH, paddedSize);
  inCtx.drawImage(sourceCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height, 0, 0, drawW, drawH);

  return buildDeimTensorData(inCtx.getImageData(0, 0, inW, inH).data, inW * inH, invertDark);
}

export async function detectLines(
  sourceCanvas: HTMLCanvasElement,
  invertDark: boolean,
  onProgress: ProgressCallback,
  env: SessionEnv & CanvasEnv & { readonly vocab: VocabCache },
): Promise<Result<DetectedBox[], AssetFailure>> {
  const loaded = await loadSession("deim", "レイアウトモデル", onProgress, env);
  return loaded.ok ? ok(await detectWith(loaded.value, sourceCanvas, invertDark, env)) : loaded;
}

async function detectWith(
  session: OrtSession,
  sourceCanvas: HTMLCanvasElement,
  invertDark: boolean,
  env: SessionEnv & CanvasEnv & { readonly vocab: VocabCache },
): Promise<DetectedBox[]> {
  const { ort } = env;
  const { h: inH, w: inW } = MODEL_INPUT_SIZE.deim;
  const paddedSize = Math.max(sourceCanvas.width, sourceCanvas.height);

  const primaryInput = session.inputNames[0];
  if (!primaryInput) {
    return [];
  }
  const inCanvas = env.document.createElement("canvas");
  inCanvas.width = inW;
  inCanvas.height = inH;
  const tensorData = buildDeimTensor(sourceCanvas, inCanvas, paddedSize, invertDark);
  const feeds: Record<string, OrtTensor> = {
    [primaryInput]: createOrtTensor(ort, "float32", tensorData, [1, 3, inH, inW]),
  };

  const sizeName = session.inputNames[1];
  if (sizeName) {
    feeds[sizeName] = createOrtTensor(
      ort,
      "int64",
      new BigInt64Array([BigInt(paddedSize), BigInt(paddedSize)]),
      [1, 2],
    );
  }

  const outputs = await session.run(feeds);
  return fromMaybe(
    Maybe.gen(function* () {
      const resolved = yield* Maybe.unwrap(pickDeimOutputs(outputs));
      const classNames = yield* Maybe.unwrap(env.vocab.classNames);
      const detected = extractDetectedBoxes(
        resolved,
        classNames,
        sourceCanvas.width,
        sourceCanvas.height,
      );
      return nms(detected, 0.35, 0.7)
        .filter((box) => hasVisibleContrast(sourceCanvas, box, env))
        .slice(0, MAX_DETECTED_LINES);
    }),
    [],
  );
}
