import {
  asDevicePx,
  fromMaybe,
  just,
  Maybe,
  maybe,
  nothing,
  scaleDeviceToModel,
} from "../../../../shared/model";
import { IMAGENET_MEAN, IMAGENET_STD, LINE_CLASS_NAMES } from "../../config/assets";
import { nms } from "../../lib/deim/nms";
import { isVisibleBoxSize } from "../../lib/image/box";
import type { DetectedBox, ProgressCb } from "../../model/types";
import { getClassNames } from "../cache/vocab";
import type { FetchResourceEnv } from "../cache/opfs";
import { getCtx2d } from "../image/canvas";
import { hasVisibleContrast } from "../image/visibility";
import {
  createOrtTensor,
  extractInputHW,
  getInputMeta,
  getSession,
  type OrtSession,
  type OrtTensor,
} from "./session";

const MAX_DETECTED_LINES = 200;

interface ResolvedDeimOutputs {
  readonly labelsTensor: OrtTensor;
  readonly boxesTensor: OrtTensor;
  readonly scoresTensor: OrtTensor;
}

interface FoundDeimOutputs {
  readonly labelsTensor: Maybe<OrtTensor>;
  readonly boxesTensor: Maybe<OrtTensor>;
  readonly scoresTensor: Maybe<OrtTensor>;
}

const NO_OUTPUTS: FoundDeimOutputs = {
  labelsTensor: nothing(),
  boxesTensor: nothing(),
  scoresTensor: nothing(),
};

function placeByName(found: FoundDeimOutputs, name: string, t: OrtTensor): FoundDeimOutputs {
  const lname = name.toLowerCase();
  if (lname.includes("label") || lname.includes("class")) {
    return { ...found, labelsTensor: just(t) };
  }
  if (lname.includes("box")) {
    return { ...found, boxesTensor: just(t) };
  }
  if (lname.includes("score") || lname.includes("conf")) {
    return { ...found, scoresTensor: just(t) };
  }
  return found;
}

/** Element types an ONNX export may give the class-label output. */
const LABEL_TENSOR_TYPES: ReadonlySet<string> = new Set(["int64", "int32"]);

/** 名前で決まらなかった枠だけを、テンソルの形と型から埋める。 */
function placeByShape(found: FoundDeimOutputs, t: OrtTensor): FoundDeimOutputs {
  if (found.boxesTensor.kind === "nothing" && t.dims[t.dims.length - 1] === 4) {
    return { ...found, boxesTensor: just(t) };
  }
  if (found.labelsTensor.kind === "nothing" && LABEL_TENSOR_TYPES.has(t.type)) {
    return { ...found, labelsTensor: just(t) };
  }
  if (found.scoresTensor.kind === "nothing" && t.type === "float32") {
    return { ...found, scoresTensor: just(t) };
  }
  return found;
}

function isComplete(found: FoundDeimOutputs): boolean {
  return (
    found.labelsTensor.kind === "just" &&
    found.boxesTensor.kind === "just" &&
    found.scoresTensor.kind === "just"
  );
}

function resolveDeimOutputs(
  session: OrtSession,
  outputs: Record<string, OrtTensor>,
): Maybe<ResolvedDeimOutputs> {
  const present = session.outputNames.flatMap((name) => {
    const t = outputs[name];
    return t ? [{ name, t }] : [];
  });
  const byName = present.reduce((found, { name, t }) => placeByName(found, name, t), NO_OUTPUTS);
  const found = isComplete(byName)
    ? byName
    : present.reduce((acc, { t }) => placeByShape(acc, t), byName);
  return Maybe.gen(function* () {
    return {
      labelsTensor: yield* Maybe.unwrap(found.labelsTensor),
      boxesTensor: yield* Maybe.unwrap(found.boxesTensor),
      scoresTensor: yield* Maybe.unwrap(found.scoresTensor),
    };
  });
}

function buildDeimTensor(
  sourceCanvas: HTMLCanvasElement,
  inW: number,
  inH: number,
  paddedSize: number,
  invertDark: boolean,
): Float32Array {
  const inCanvas = document.createElement("canvas");
  inCanvas.width = inW;
  inCanvas.height = inH;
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

function isLine(name: string): boolean {
  return (LINE_CLASS_NAMES.has(name) || name.startsWith("line_")) && !name.includes("ruby");
}

function collectLineClassIds(classNames: ReadonlyMap<number, string>): Set<number> {
  return new Set([...classNames.entries()].filter(([, name]) => isLine(name)).map(([id]) => id));
}

function extractDetectedBoxes(
  resolved: ResolvedDeimOutputs,
  classNames: ReadonlyMap<number, string>,
  srcW: number,
  srcH: number,
): DetectedBox[] {
  const labels = resolved.labelsTensor.data;
  const boxes = resolved.boxesTensor.data;
  const scores = resolved.scoresTensor.data;
  const lineClassIds = collectLineClassIds(classNames);
  const detected: DetectedBox[] = [];

  for (let i = 0; i < scores.length; i++) {
    const score = Number(scores[i]);
    if (score < 0.35) {
      continue;
    }

    const classId = Number(labels[i]) - 1;
    if (lineClassIds.size > 0 && !lineClassIds.has(classId)) {
      continue;
    }

    const x1 = Math.max(0, Math.min(srcW, Number(boxes[i * 4])));
    const y1 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 1])));
    const x2 = Math.max(0, Math.min(srcW, Number(boxes[i * 4 + 2])));
    const y2 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 3])));
    const w = x2 - x1;
    const h = y2 - y1;
    if (!isVisibleBoxSize(w, h)) {
      continue;
    }

    detected.push({
      x1,
      y1,
      x2,
      y2,
      w,
      h,
      cx: (x1 + x2) * 0.5,
      cy: (y1 + y2) * 0.5,
      score,
      className: classNames.get(classId) ?? "",
    });
  }
  return detected;
}

export async function detectLines(
  sourceCanvas: HTMLCanvasElement,
  invertDark: boolean,
  onProgress: ProgressCb,
  fetchEnv: FetchResourceEnv,
): Promise<DetectedBox[]> {
  const session = await getSession("deim", "レイアウトモデル", onProgress, fetchEnv);
  const { h: inH, w: inW } = extractInputHW(session, 800, 800);
  const paddedSize = Math.max(sourceCanvas.width, sourceCanvas.height);

  const primaryInput = session.inputNames[0];
  if (!primaryInput) {
    return [];
  }
  const tensorData = buildDeimTensor(sourceCanvas, inW, inH, paddedSize, invertDark);
  const feeds: Record<string, OrtTensor> = {
    [primaryInput]: createOrtTensor("float32", tensorData, [1, 3, inH, inW]),
  };

  const sizeName = session.inputNames[1];
  if (sizeName) {
    const isInt32 = maybe(false, (m) => m.type === "int32", getInputMeta(session, sizeName));
    feeds[sizeName] = isInt32
      ? createOrtTensor("int32", new Int32Array([paddedSize, paddedSize]), [1, 2])
      : createOrtTensor(
          "int64",
          new BigInt64Array([BigInt(paddedSize), BigInt(paddedSize)]),
          [1, 2],
        );
  }

  const outputs = await session.run(feeds);
  return fromMaybe(
    [],
    Maybe.gen(function* () {
      const resolved = yield* Maybe.unwrap(resolveDeimOutputs(session, outputs));
      const classNames = yield* Maybe.unwrap(getClassNames());
      const detected = extractDetectedBoxes(
        resolved,
        classNames,
        sourceCanvas.width,
        sourceCanvas.height,
      );
      return nms(detected, 0.35, 0.7)
        .filter((box) => hasVisibleContrast(sourceCanvas, box))
        .slice(0, MAX_DETECTED_LINES);
    }),
  );
}
