import {
  composeWire,
  createWire,
  Effect,
  err,
  handle,
  pure,
  type Result,
  type Wire,
} from "../../../shared/model";
import type { OcrFailure, OcrStepFailure } from "../../../entities/ocr";
import { lineRecognitionWire } from "./cascade";
import {
  abortablePerform,
  type AbortableOcrEffect,
  type AbortableOcrSignature,
  type AbortReason,
  type OcrEffect,
  type OcrSignature,
  type ParseqSignature,
  type PipelineSignature,
} from "./signature";

/** Ends the program if the job was cancelled, or if the clock has passed `deadlineAt`. */
function abortIfCancelledOrLate(deadlineAt: number): AbortableOcrEffect<undefined> {
  return Effect.gen(function* () {
    if (yield* abortablePerform({ kind: "ReadCancelled" })) {
      return yield* abortablePerform({ kind: "Abort", reason: "cancelled" });
    }
    if ((yield* abortablePerform({ kind: "ReadNow" })) > deadlineAt) {
      return yield* abortablePerform({ kind: "Abort", reason: "timedOut" });
    }
    return undefined;
  });
}

/** 最小権限エフェクト ParseqOp を外部エフェクトへ埋め込む配線 */
function embedParseqWire(deadlineAt: number): Wire<ParseqSignature, AbortableOcrSignature> {
  return createWire<ParseqSignature, AbortableOcrSignature>({
    RunParseq: (op) => abortablePerform(op),
    AbortPoint: () => abortIfCancelledOrLate(deadlineAt),
  });
}

/** PipelineOp（抽象）を外部インターフェースへ接続する上位配線。中断の判定はここで決まる */
export function pipelineWire(deadlineAt: number): Wire<PipelineSignature, AbortableOcrSignature> {
  const recognizeLineWire = composeWire(lineRecognitionWire, embedParseqWire(deadlineAt));
  return createWire<PipelineSignature, AbortableOcrSignature>({
    DetectDarkBackground: (op) => abortablePerform(op),
    HasVisibleContent: (op) => abortablePerform(op),
    EnsureVocab: (op) => abortablePerform(op),
    DetectLines: (op) => abortablePerform(op),
    RecognizeLine: (op) => recognizeLineWire(op),
    ReportProgress: (op) => abortablePerform(op),
    YieldToEventLoop: (op) => abortablePerform(op),
    AbortPoint: () => abortIfCancelledOrLate(deadlineAt),
  });
}

const ABORT_FAILURES: Readonly<Record<AbortReason, OcrFailure>> = {
  cancelled: { kind: "cancelled" },
  timedOut: { kind: "timedOut" },
};

/**
 * Handles `Abort` as an exception is handled: its clause does not resume, so the rest of the
 * program is dropped and the run ends with the reason as its failure (Plotkin & Pretnar, "Handling
 * Algebraic Effects", LMCS 2013, section 1.2). What is left performs the runtime's operations alone.
 */
export function abortsAsFailure<A>(
  program: AbortableOcrEffect<Result<A, OcrStepFailure>>,
): OcrEffect<Result<A, OcrFailure>> {
  return handle<
    AbortableOcrSignature,
    "Abort",
    OcrSignature,
    Result<A, OcrStepFailure>,
    Result<A, OcrFailure>
  >(program, (end) => pure(end), {
    Abort: ({ reason }) => pure(err(ABORT_FAILURES[reason])),
  });
}
