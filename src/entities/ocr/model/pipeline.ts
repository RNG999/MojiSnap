import { err, flatMap, ok, pure, type Result } from "../../../shared/model";
import { formatRecognizedLines } from "../lib/reading/paragraph";
import { orderLinesXyCut } from "../lib/reading/xycut";
import { recognizeLineProgram } from "./cascade";
import { ocrPerform, type OcrEffect } from "./ops";
import type { DetectedBox, DirMode, OrderedLine, RecognizedLine } from "./types";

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
  };
}

function recognizeLinesSequentially(
  ordered: readonly OrderedLine[],
  index: number,
  invertDark: boolean,
  acc: readonly RecognizedLine[],
): OcrEffect<Result<readonly RecognizedLine[], string>> {
  const line = ordered[index];
  if (!line) {
    return pure(ok(acc));
  }
  const { box, blockId, isVertical } = line;
  const progress = 0.15 + (0.85 * index) / ordered.length;

  return flatMap(ocrPerform({ kind: "CheckAbort" }), () =>
    flatMap(ocrPerform({ kind: "ReportProgress", status: "OCR認識中...", progress }), () =>
      flatMap(ocrPerform({ kind: "YieldFrame" }), () =>
        flatMap(ocrPerform({ kind: "CheckAbort" }), () =>
          flatMap(recognizeLineProgram(box, isVertical, invertDark), (lineRes) =>
            flatMap(ocrPerform({ kind: "CheckAbort" }), () => {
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

export function recognizeOcrProgram(
  dirMode: DirMode,
  imageWidth: number,
  imageHeight: number,
): OcrEffect<Result<string, string>> {
  return flatMap(ocrPerform({ kind: "DetectDarkBackground" }), (invertDark) =>
    flatMap(ocrPerform({ kind: "EnsureConfigs" }), (cfgRes) => {
      if (!cfgRes.ok) {
        return pure(err(cfgRes.error));
      }
      return flatMap(ocrPerform({ kind: "CheckAbort" }), () =>
        flatMap(
          ocrPerform({ kind: "ReportProgress", status: "レイアウト解析中...", progress: 0 }),
          () =>
            flatMap(ocrPerform({ kind: "YieldFrame" }), () =>
              flatMap(ocrPerform({ kind: "CheckAbort" }), () =>
                flatMap(ocrPerform({ kind: "DetectLines", invertDark }), (detectRes) => {
                  if (!detectRes.ok) {
                    return pure(err(detectRes.error));
                  }
                  return flatMap(ocrPerform({ kind: "CheckAbort" }), () => {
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
                    return flatMap(ocrPerform({ kind: "HasVisibleContent" }), (visible) => {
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
