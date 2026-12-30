import { err, flatMap, nothing, ok, pure, subst, type Result } from "../../../shared/model";
import { orderLinesXyCut } from "../lib/order/xycut";
import { formatRecognizedLines } from "../lib/paragraph/format";
import type { DirMode } from "../../../entities/ocr";
import { pipelinePerform, type OcrEffect, type PipelineEffect } from "./ops";
import type { DetectedBox, OrderedLine, RecognizedLine } from "./types";
import { pipelineWire } from "./wiring";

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
  };
}

function recognizeLinesSequentially(
  ordered: readonly OrderedLine[],
  index: number,
  invertDark: boolean,
  acc: readonly RecognizedLine[],
): PipelineEffect<Result<readonly RecognizedLine[], string>> {
  const line = ordered[index];
  if (!line) {
    return pure(ok(acc));
  }
  const { box, blockId, isVertical } = line;
  const progress = 0.15 + (0.85 * index) / ordered.length;

  return flatMap(pipelinePerform({ kind: "CheckAbort" }), () =>
    flatMap(pipelinePerform({ kind: "ReportProgress", status: "OCR認識中...", progress }), () =>
      flatMap(pipelinePerform({ kind: "YieldFrame" }), () =>
        flatMap(pipelinePerform({ kind: "CheckAbort" }), () =>
          flatMap(
            pipelinePerform({ kind: "RecognizeLine", box, isVertical, invertDark }),
            (lineRes) =>
              flatMap(pipelinePerform({ kind: "CheckAbort" }), () => {
                if (!lineRes.ok) {
                  return pure(err(lineRes.error));
                }
                const nextAcc = lineRes.value
                  ? [...acc, { box, blockId, isVertical, text: lineRes.value }]
                  : acc;
                return recognizeLinesSequentially(ordered, index + 1, invertDark, nextAcc);
              }),
          ),
        ),
      ),
    ),
  );
}

/** 抽象エフェクト PipelineOp のみで記述した OCR パイプライン（PARSeq 実装を知らない） @visibleForTesting */
export function buildOcrPipelineProgram(
  dirMode: DirMode,
  imageWidth: number,
  imageHeight: number,
): PipelineEffect<Result<string, string>> {
  return flatMap(pipelinePerform({ kind: "DetectDarkBackground" }), (invertDark) =>
    flatMap(pipelinePerform({ kind: "EnsureVocab" }), (cfgRes) => {
      if (!cfgRes.ok) {
        return pure(err(cfgRes.error));
      }
      return flatMap(pipelinePerform({ kind: "CheckAbort" }), () =>
        flatMap(
          pipelinePerform({ kind: "ReportProgress", status: "レイアウト解析中...", progress: 0 }),
          () =>
            flatMap(pipelinePerform({ kind: "YieldFrame" }), () =>
              flatMap(pipelinePerform({ kind: "CheckAbort" }), () =>
                flatMap(pipelinePerform({ kind: "DetectLines", invertDark }), (detectRes) => {
                  if (!detectRes.ok) {
                    return pure(err(detectRes.error));
                  }
                  return flatMap(pipelinePerform({ kind: "CheckAbort" }), () => {
                    if (detectRes.value.length > 0) {
                      const { lines: ordered } = orderLinesXyCut(detectRes.value, dirMode);
                      return flatMap(
                        recognizeLinesSequentially(ordered, 0, invertDark, []),
                        (linesRes) =>
                          linesRes.ok
                            ? pure(ok(formatRecognizedLines(linesRes.value)))
                            : pure(err(linesRes.error)),
                      );
                    }
                    return flatMap(pipelinePerform({ kind: "HasVisibleContent" }), (visible) => {
                      if (!visible) {
                        return pure(ok(""));
                      }
                      const { lines: ordered } = orderLinesXyCut(
                        [createFullImageBox(imageWidth, imageHeight)],
                        dirMode,
                      );
                      return flatMap(
                        recognizeLinesSequentially(ordered, 0, invertDark, []),
                        (linesRes) =>
                          linesRes.ok
                            ? pure(ok(formatRecognizedLines(linesRes.value)))
                            : pure(err(linesRes.error)),
                      );
                    });
                  });
                }),
              ),
            ),
        ),
      );
    }),
  );
}

/** 自由モナドの Kleisli 拡張 subst(pipelineWire, ...) で外部 OcrOp へ配線した実行可能プログラム */
export function recognizeOcrProgram(
  dirMode: DirMode,
  imageWidth: number,
  imageHeight: number,
): OcrEffect<Result<string, string>> {
  return subst(pipelineWire, buildOcrPipelineProgram(dirMode, imageWidth, imageHeight));
}
