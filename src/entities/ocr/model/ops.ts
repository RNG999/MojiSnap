import { perform, type Effect, type Result } from "../../../shared/model";
import type { DetectedBox, ParseqModelKey, ParseqPrediction } from "./types";

/** 下位ランタイム（ONNX / Canvas / OPFS）が提供する外部エフェクト */
export type OcrOp =
  | { readonly kind: "DetectDarkBackground" }
  | { readonly kind: "HasVisibleContent" }
  | { readonly kind: "EnsureVocab" }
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
  readonly EnsureVocab: Result<undefined, string>;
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

/** 行認識カスケード（cascade.ts）に許可する最小権限エフェクト */
export type ParseqOp = Extract<OcrOp, { readonly kind: "RunParseq" | "CheckAbort" }>;

export type ParseqAnswers = Pick<OcrAnswers, "RunParseq" | "CheckAbort">;

export type ParseqEffect<A> = Effect<ParseqOp, ParseqAnswers, A>;

export function parseqPerform<O extends ParseqOp>(op: O): ParseqEffect<ParseqAnswers[O["kind"]]> {
  return perform<ParseqOp, ParseqAnswers, O>(op);
}

/** パイプライン上位が要求する抽象エフェクト（PARSeq や TTA の実装詳細を知らない） */
export type RecognizeLineOp = {
  readonly kind: "RecognizeLine";
  readonly box: DetectedBox;
  readonly isVertical: boolean;
  readonly invertDark: boolean;
};

export type PipelineOp = Exclude<OcrOp, { readonly kind: "RunParseq" }> | RecognizeLineOp;

export type PipelineAnswers = Omit<OcrAnswers, "RunParseq"> & {
  readonly RecognizeLine: Result<string, string>;
};

export type PipelineEffect<A> = Effect<PipelineOp, PipelineAnswers, A>;

export function pipelinePerform<O extends PipelineOp>(
  op: O,
): PipelineEffect<PipelineAnswers[O["kind"]]> {
  return perform<PipelineOp, PipelineAnswers, O>(op);
}
