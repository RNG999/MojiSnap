import { just, Maybe, nothing, toMaybe } from "../../../../shared/model";
import { LINE_CLASS_NAMES } from "../../config/assets";
import type { DetectedBox } from "../../model/types";
import { isVisibleBoxSize } from "../image/box";

export interface DeimOutputTensor {
  readonly data: Float32Array | Int32Array | BigInt64Array;
  readonly dims: readonly number[];
  readonly type: string;
}

export interface PickedDeimOutputs {
  readonly labelsTensor: DeimOutputTensor;
  readonly boxesTensor: DeimOutputTensor;
  readonly scoresTensor: DeimOutputTensor;
}

interface FoundDeimOutputs {
  readonly labelsTensor: Maybe<DeimOutputTensor>;
  readonly boxesTensor: Maybe<DeimOutputTensor>;
  readonly scoresTensor: Maybe<DeimOutputTensor>;
}

const NO_OUTPUTS: FoundDeimOutputs = {
  labelsTensor: nothing(),
  boxesTensor: nothing(),
  scoresTensor: nothing(),
};

function placeByName(found: FoundDeimOutputs, name: string, t: DeimOutputTensor): FoundDeimOutputs {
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

const MIN_SCORE = 0.35;
const LABEL_TENSOR_TYPES: ReadonlySet<string> = new Set(["int64", "int32"]);

function placeByShape(found: FoundDeimOutputs, t: DeimOutputTensor): FoundDeimOutputs {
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

function holds(found: FoundDeimOutputs, t: DeimOutputTensor): boolean {
  return [found.labelsTensor, found.boxesTensor, found.scoresTensor].some(
    (placed) => placed.kind === "just" && placed.value === t,
  );
}

export function pickDeimOutputs(
  outputNames: readonly string[],
  outputs: Record<string, DeimOutputTensor>,
): Maybe<PickedDeimOutputs> {
  const present = outputNames.flatMap((name) => {
    const t = outputs[name];
    return t ? [{ name, t }] : [];
  });
  const byName = present.reduce((found, { name, t }) => placeByName(found, name, t), NO_OUTPUTS);
  const found = present
    .filter(({ t }) => !holds(byName, t))
    .reduce((acc, { t }) => placeByShape(acc, t), byName);
  return Maybe.gen(function* () {
    return {
      labelsTensor: yield* Maybe.unwrap(found.labelsTensor),
      boxesTensor: yield* Maybe.unwrap(found.boxesTensor),
      scoresTensor: yield* Maybe.unwrap(found.scoresTensor),
    };
  });
}

function isLine(name: string): boolean {
  return (LINE_CLASS_NAMES.has(name) || name.startsWith("line_")) && !name.includes("ruby");
}

function collectLineClassIds(classNames: ReadonlyMap<number, string>): ReadonlySet<number> {
  return new Set([...classNames.entries()].filter(([, name]) => isLine(name)).map(([id]) => id));
}

export function extractDetectedBoxes(
  resolved: PickedDeimOutputs,
  classNames: ReadonlyMap<number, string>,
  srcW: number,
  srcH: number,
): DetectedBox[] {
  const labels = resolved.labelsTensor.data;
  const boxes = resolved.boxesTensor.data;
  const scores = resolved.scoresTensor.data;
  const lineClassIds = collectLineClassIds(classNames);

  return Array.from(scores, Number).flatMap((score, i) => {
    const classId = Number(labels[i]) - 1;
    if (score < MIN_SCORE || (lineClassIds.size > 0 && !lineClassIds.has(classId))) {
      return [];
    }
    const x1 = Math.max(0, Math.min(srcW, Number(boxes[i * 4])));
    const y1 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 1])));
    const x2 = Math.max(0, Math.min(srcW, Number(boxes[i * 4 + 2])));
    const y2 = Math.max(0, Math.min(srcH, Number(boxes[i * 4 + 3])));
    const w = x2 - x1;
    const h = y2 - y1;
    if (!isVisibleBoxSize(w, h)) {
      return [];
    }
    return [
      {
        x1,
        y1,
        x2,
        y2,
        w,
        h,
        cx: (x1 + x2) * 0.5,
        cy: (y1 + y2) * 0.5,
        score,
        className: toMaybe(classNames.get(classId)),
      },
    ];
  });
}
