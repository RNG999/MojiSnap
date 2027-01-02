import { just, Maybe, toMaybe } from "../../../../shared/model";
import { LINE_CLASS_NAMES } from "../../config/assets";
import type { DetectedBox, ParseqModelKey } from "../../model/types";
import { isVisibleBoxSize } from "../image/box";

export interface DeimOutputTensor {
  readonly data: Float32Array | BigInt64Array;
}

export interface PickedDeimOutputs {
  readonly labelsTensor: DeimOutputTensor;
  readonly boxesTensor: DeimOutputTensor;
  readonly scoresTensor: DeimOutputTensor;
  readonly charCountTensor: DeimOutputTensor;
}

const MIN_SCORE = 0.35;

/** The detector is pinned by its hash, so its outputs are known by name; nothing is guessed. */
export function pickDeimOutputs(
  outputs: Readonly<Record<string, DeimOutputTensor>>,
): Maybe<PickedDeimOutputs> {
  return Maybe.gen(function* () {
    return {
      labelsTensor: yield* Maybe.unwrap(toMaybe(outputs["labels"])),
      boxesTensor: yield* Maybe.unwrap(toMaybe(outputs["boxes"])),
      scoresTensor: yield* Maybe.unwrap(toMaybe(outputs["scores"])),
      charCountTensor: yield* Maybe.unwrap(toMaybe(outputs["char_count"])),
    };
  });
}

/**
 * The detector sorts a line into three lengths, and NDLOCR-Lite 2.0.0 (ocr.py, process_cascade)
 * starts from the recogniser of that length: 3 is the shortest, 2 the middle, anything else the longest.
 */
function firstModelOf(charCountClass: number): ParseqModelKey {
  if (charCountClass === 3) {
    return "parseq30";
  }
  return charCountClass === 2 ? "parseq50" : "parseq100";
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
  const charCounts = resolved.charCountTensor.data;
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
        firstModel: just(firstModelOf(Number(charCounts[i]))),
      },
    ];
  });
}
