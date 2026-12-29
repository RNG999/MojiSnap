import type { Ratio } from "../../../shared/model";

export type OcrResultResponse =
  | {
      readonly kind: "ok";
      readonly text: string;
      readonly copied: boolean;
      readonly thumb: string;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly error: string };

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
  readonly geoMeanProb: Ratio;
  readonly minProb: Ratio;
  readonly charCount: number;
}
