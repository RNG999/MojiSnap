import {
  perform,
  type OpOf,
  type OutcomeOf,
  type Effect,
  type Result,
} from "../../../shared/model";
import type { OcrStepFailure } from "../../../entities/ocr";
import type { DetectedBox, ParseqModelKey, ParseqPrediction } from "./types";

/** 下位ランタイム（ONNX / Canvas / OPFS）が提供する外部エフェクト */
export interface OcrSignature {
  readonly DetectDarkBackground: { readonly in: Record<never, never>; readonly out: boolean };
  readonly HasVisibleContent: { readonly in: Record<never, never>; readonly out: boolean };
  readonly EnsureVocab: {
    readonly in: Record<never, never>;
    readonly out: Result<undefined, OcrStepFailure>;
  };
  readonly DetectLines: {
    readonly in: { readonly invertDark: boolean };
    readonly out: Result<readonly DetectedBox[], OcrStepFailure>;
  };
  readonly RunParseq: {
    readonly in: {
      readonly modelKey: ParseqModelKey;
      readonly box: DetectedBox;
      readonly isVertical: boolean;
      readonly pad: number;
      readonly invertDark: boolean;
      readonly normalizeContrast: boolean;
    };
    readonly out: Result<ParseqPrediction, OcrStepFailure>;
  };
  readonly ReportProgress: {
    readonly in: { readonly status: string; readonly progress: number };
    readonly out: undefined;
  };
  readonly YieldToEventLoop: { readonly in: Record<never, never>; readonly out: undefined };
  readonly ReadCancelled: { readonly in: Record<never, never>; readonly out: boolean };
  readonly ReadNow: { readonly in: Record<never, never>; readonly out: number };
}

export type AbortReason = "cancelled" | "timedOut";

/**
 * Ends the program where it is: nothing is an outcome of `Abort`, so nothing resumes it. It is
 * handled in this layer, by `abortsAsError`, and is no operation of the runtime.
 */
export interface AbortSignature {
  readonly Abort: { readonly in: { readonly reason: AbortReason }; readonly out: never };
}

/** What the wires of this feature lead to: the runtime's operations, and ending early. */
export type AbortableOcrSignature = OcrSignature & AbortSignature;

export type AbortableOcrEffect<A> = Effect<AbortableOcrSignature, A>;

export function abortablePerform<K extends keyof AbortableOcrSignature>(
  op: OpOf<AbortableOcrSignature, K>,
): AbortableOcrEffect<OutcomeOf<AbortableOcrSignature, K>> {
  return perform<AbortableOcrSignature, K>(op);
}

/** The point at which a program lets itself be ended; what ends it is decided by its wire. */
export interface AbortPointSignature {
  readonly AbortPoint: { readonly in: Record<never, never>; readonly out: undefined };
}

export type OcrOp = OpOf<OcrSignature>;

export type OcrEffect<A> = Effect<OcrSignature, A>;

export function ocrPerform<K extends keyof OcrSignature>(
  op: OpOf<OcrSignature, K>,
): OcrEffect<OutcomeOf<OcrSignature, K>> {
  return perform<OcrSignature, K>(op);
}

/** 行認識カスケード（cascade.ts）に許可する最小権限エフェクト */
export type ParseqSignature = Pick<OcrSignature, "RunParseq"> & AbortPointSignature;

export type ParseqOp = OpOf<ParseqSignature>;

export type ParseqEffect<A> = Effect<ParseqSignature, A>;

export function parseqPerform<K extends keyof ParseqSignature>(
  op: OpOf<ParseqSignature, K>,
): ParseqEffect<OutcomeOf<ParseqSignature, K>> {
  return perform<ParseqSignature, K>(op);
}

/** パイプライン上位が要求する抽象エフェクト（PARSeq や TTA の実装詳細を知らない） */
export interface RecognizeLineSignature {
  readonly RecognizeLine: {
    readonly in: {
      readonly box: DetectedBox;
      readonly isVertical: boolean;
      readonly invertDark: boolean;
    };
    readonly out: Result<string, OcrStepFailure>;
  };
}

export type RecognizeLineOp = OpOf<RecognizeLineSignature>;

export type PipelineSignature = Omit<OcrSignature, "RunParseq" | "ReadCancelled" | "ReadNow"> &
  AbortPointSignature &
  RecognizeLineSignature;

export type PipelineOp = OpOf<PipelineSignature>;

export type PipelineEffect<A> = Effect<PipelineSignature, A>;

export function pipelinePerform<K extends keyof PipelineSignature>(
  op: OpOf<PipelineSignature, K>,
): PipelineEffect<OutcomeOf<PipelineSignature, K>> {
  return perform<PipelineSignature, K>(op);
}
