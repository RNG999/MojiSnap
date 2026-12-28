import { perform, type Effect, type Result } from "../../../shared/model";
import type { DetectedBox, ParseqModelKey, ParseqPrediction } from "./types";

export type OcrOp =
  | { readonly kind: "DetectDarkBackground" }
  | { readonly kind: "HasVisibleContent" }
  | { readonly kind: "EnsureConfigs" }
  | { readonly kind: "DetectLines"; readonly invertDark: boolean }
  | {
      readonly kind: "RunParseq";
      readonly modelKey: ParseqModelKey;
      readonly box: DetectedBox;
      readonly isVertical: boolean;
      readonly pad: number;
      readonly invertDark: boolean;
      readonly normalizeContrast: boolean;
    }
  | { readonly kind: "ReportProgress"; readonly status: string; readonly progress: number }
  | { readonly kind: "YieldFrame" }
  | { readonly kind: "CheckAbort" };

export interface OcrAnswers {
  readonly DetectDarkBackground: boolean;
  readonly HasVisibleContent: boolean;
  readonly EnsureConfigs: Result<undefined, string>;
  readonly DetectLines: Result<readonly DetectedBox[], string>;
  readonly RunParseq: Result<ParseqPrediction, string>;
  readonly ReportProgress: undefined;
  readonly YieldFrame: undefined;
  readonly CheckAbort: undefined;
}

export type OcrEffect<A> = Effect<OcrOp, OcrAnswers, A>;

export function ocrPerform<O extends OcrOp>(op: O): OcrEffect<OcrAnswers[O["kind"]]> {
  return perform<OcrOp, OcrAnswers, O>(op);
}
