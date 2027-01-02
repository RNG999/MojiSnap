import { asDevicePx, fromMaybe, Maybe, maybe, scaleDeviceToModel } from "../../../../shared/model";
import { IMAGENET_MEAN, IMAGENET_STD } from "../../config/assets";
import { nms } from "../../lib/deim/nms";
import { extractDetectedBoxes, pickDeimOutputs } from "../../lib/deim/outputs";
import type { DetectedBox, ProgressCallback } from "../../model/types";
import { getClassNames } from "../cache/vocab";
import { getCtx2d, type CanvasEnv } from "../image/canvas";
import { hasVisibleContrast } from "../image/visibility";
import {
  createOrtTensor,
  extractInputHW,
  getInputMeta,
  loadSession,
  type SessionEnv,
  type OrtTensor,
} from "./session";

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

  const rgba = inCtx.getImageData(0, 0, inW, inH).data;
  const planeSize = inW * inH;
  const tensorData = new Float32Array(3 * planeSize);
  for (let i = 0; i < planeSize; i++) {
    const p = i * 4;
    const rawR = rgba[p] ?? 0;
    const rawG = rgba[p + 1] ?? 0;
    const rawB = rgba[p + 2] ?? 0;
    const r = invertDark ? 255 - rawR : rawR;
    const g = invertDark ? 255 - rawG : rawG;
    const b = invertDark ? 255 - rawB : rawB;
    tensorData[i] = (r / 255 - IMAGENET_MEAN[0]) / IMAGENET_STD[0];
    tensorData[planeSize + i] = (g / 255 - IMAGENET_MEAN[1]) / IMAGENET_STD[1];
    tensorData[2 * planeSize + i] = (b / 255 - IMAGENET_MEAN[2]) / IMAGENET_STD[2];
  }
  return tensorData;
}

export async function detectLines(
  sourceCanvas: HTMLCanvasElement,
  invertDark: boolean,
  onProgress: ProgressCallback,
  env: SessionEnv & CanvasEnv,
): Promise<DetectedBox[]> {
  const { ort } = env;
  const session = await loadSession("deim", "レイアウトモデル", onProgress, env);
  const { h: inH, w: inW } = extractInputHW(session, 800, 800);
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
    const isInt32 = maybe(getInputMeta(session, sizeName), false, (m) => m["type"] === "int32");
    feeds[sizeName] = isInt32
      ? createOrtTensor(ort, "int32", new Int32Array([paddedSize, paddedSize]), [1, 2])
      : createOrtTensor(
          ort,
          "int64",
          new BigInt64Array([BigInt(paddedSize), BigInt(paddedSize)]),
          [1, 2],
        );
  }

  const outputs = await session.run(feeds);
  return fromMaybe(
    Maybe.gen(function* () {
      const resolved = yield* Maybe.unwrap(pickDeimOutputs(session.outputNames, outputs));
      const classNames = yield* Maybe.unwrap(getClassNames());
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
