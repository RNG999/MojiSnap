import type { JobId, UnitInterval } from "../../../shared/model";

export type DirMode = "auto" | "h" | "v";

export type OcrResultResponse =
  | {
      readonly kind: "ok";
      readonly text: string;
      readonly copied: boolean;
      readonly thumb: string;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly error: string };

export const DIR_MODES: ReadonlyArray<{
  readonly id: DirMode;
  readonly label: string;
}> = [
  { id: "auto", label: "自動" },
  { id: "h", label: "横書き" },
  { id: "v", label: "縦書き" },
];

export function isDirMode(value: unknown): value is DirMode {
  return DIR_MODES.some((m) => m.id === value);
}

export interface RunningJob {
  readonly id: JobId;
  readonly status: string;
  readonly progress: UnitInterval;
  readonly thumb: string;
}

export type ModelKey = "deim" | "parseq30" | "parseq50" | "parseq100";
export type ParseqModelKey = Exclude<ModelKey, "deim">;
export type ProgressCb = (status: string, progress: number) => void;

export interface DetectedBox {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
  readonly score: number;
  readonly className?: string;
}

export interface OrderedLine {
  readonly box: DetectedBox;
  readonly blockId: number;
  readonly isVertical: boolean;
}

export interface RecognizedLine {
  readonly box: DetectedBox;
  readonly blockId: number;
  readonly isVertical: boolean;
  readonly text: string;
}

export interface ParseqPrediction {
  readonly text: string;
  readonly geoMeanProb: UnitInterval;
  readonly minProb: UnitInterval;
  readonly charCount: number;
}
