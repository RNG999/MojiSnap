import type { Maybe, Ratio } from "../../../shared/model";

export type ModelKey = "deim" | "parseq30" | "parseq50" | "parseq100";
export type ParseqModelKey = Exclude<ModelKey, "deim">;
export type ProgressCallback = (status: string, progress: number) => void;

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
  readonly className: Maybe<string>;
  /** The recogniser the detector expects the line to fit, by the number of characters it predicts. */
  readonly firstModel: Maybe<ParseqModelKey>;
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
