import {
  Effect,
  err,
  bind,
  nothing,
  ok,
  pure,
  substFree,
  type Result,
} from "../../../shared/model";
import { orderLinesXyCut } from "../lib/order/xycut";
import { formatRecognizedLines } from "../lib/paragraph/format";
import type {
  AssetFailureReason,
  WritingMode,
  OcrFailure,
  OcrStepFailure,
} from "../../../entities/ocr";
import { ocrPerform, pipelinePerform, type OcrEffect, type PipelineEffect } from "./signature";
import type { DetectedBox, OrderedLine, RecognizedLine } from "./types";
import { abortsAsFailure, pipelineWire } from "./wiring";

const JOB_TIMEOUT_MS = 90_000;

function createFullImageBox(width: number, height: number): DetectedBox {
  return {
    x1: 0,
    y1: 0,
    x2: width,
    y2: height,
    w: width,
    h: height,
    cx: width * 0.5,
    cy: height * 0.5,
    score: 1,
    className: nothing(),
    firstModel: nothing(),
  };
}

function recognizeLinesSequentially(
  ordered: readonly OrderedLine[],
  index: number,
  invertDark: boolean,
  acc: readonly RecognizedLine[],
): PipelineEffect<Result<readonly RecognizedLine[], OcrStepFailure>> {
  const line = ordered[index];
  if (!line) {
    return pure(ok(acc));
  }
  const { box, blockId, isVertical } = line;
  const progress = 0.15 + (0.85 * index) / ordered.length;
  const recognized = Effect.gen(function* () {
    yield* pipelinePerform({ kind: "AbortPoint" });
    yield* pipelinePerform({ kind: "ReportProgress", status: "OCR認識中...", progress });
    yield* pipelinePerform({ kind: "YieldToEventLoop" });
    yield* pipelinePerform({ kind: "AbortPoint" });
    const lineResult = yield* pipelinePerform({
      kind: "RecognizeLine",
      box,
      isVertical,
      invertDark,
    });
    yield* pipelinePerform({ kind: "AbortPoint" });
    return lineResult;
  });

  return bind(recognized, (lineResult) => {
    if (!lineResult.ok) {
      return pure(err(lineResult.error));
    }
    const nextAcc = lineResult.value
      ? [...acc, { box, blockId, isVertical, text: lineResult.value }]
      : acc;
    return recognizeLinesSequentially(ordered, index + 1, invertDark, nextAcc);
  });
}

/** 抽象エフェクト PipelineOp のみで記述した OCR パイプライン（PARSeq 実装を知らない） @visibleForTesting */
export function buildOcrPipelineProgram(
  writingMode: WritingMode,
  imageWidth: number,
  imageHeight: number,
): PipelineEffect<Result<string, OcrStepFailure>> {
  return Effect.gen(function* () {
    const invertDark = yield* pipelinePerform({ kind: "DetectDarkBackground" });
    const vocab = yield* pipelinePerform({ kind: "EnsureVocab" });
    if (!vocab.ok) {
      return err(vocab.error);
    }
    yield* pipelinePerform({ kind: "AbortPoint" });
    yield* pipelinePerform({ kind: "ReportProgress", status: "レイアウト解析中...", progress: 0 });
    yield* pipelinePerform({ kind: "YieldToEventLoop" });
    yield* pipelinePerform({ kind: "AbortPoint" });
    const detected = yield* pipelinePerform({ kind: "DetectLines", invertDark });
    if (!detected.ok) {
      return err(detected.error);
    }
    yield* pipelinePerform({ kind: "AbortPoint" });
    if (detected.value.length === 0) {
      const visible = yield* pipelinePerform({ kind: "HasVisibleContent" });
      if (!visible) {
        return ok("");
      }
    }
    const boxes =
      detected.value.length > 0 ? detected.value : [createFullImageBox(imageWidth, imageHeight)];
    const { lines: ordered } = orderLinesXyCut(boxes, writingMode);
    const lines = yield* recognizeLinesSequentially(ordered, 0, invertDark, []);
    return lines.ok ? ok(formatRecognizedLines(lines.value)) : err(lines.error);
  });
}

/** Whether a source that gave no asset may give it when asked again; other bytes stay other bytes. */
const RETRYABLE: Readonly<Record<AssetFailureReason, boolean>> = {
  fetchTimedOut: true,
  hashMismatch: false,
  fetchFailed: true,
};

/**
 * Tries once more when a model or a vocabulary did not arrive and may arrive the next time. The
 * second try is the job's too: it starts at a point where the job lets itself be ended.
 */
function retryingOnce<A>(
  attempt: PipelineEffect<Result<A, OcrStepFailure>>,
): PipelineEffect<Result<A, OcrStepFailure>> {
  return bind(attempt, (end) =>
    !end.ok && end.error.kind === "assetUnavailable" && RETRYABLE[end.error.reason]
      ? bind(pipelinePerform({ kind: "AbortPoint" }), () => attempt)
      : pure(end),
  );
}

export function recognizeOcrProgram(
  writingMode: WritingMode,
  imageWidth: number,
  imageHeight: number,
): OcrEffect<Result<string, OcrFailure>> {
  const pipeline = retryingOnce(buildOcrPipelineProgram(writingMode, imageWidth, imageHeight));
  return bind(ocrPerform({ kind: "ReadNow" }), (startedAt) =>
    abortsAsFailure(substFree(pipelineWire(startedAt + JOB_TIMEOUT_MS), pipeline)),
  );
}
