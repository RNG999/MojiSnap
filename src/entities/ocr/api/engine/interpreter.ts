import { err, needing, ok, type AsyncHandler, type Result } from "../../../../shared/model";
import { detectDarkBackground } from "../../lib/image/canvas";
import { hasVisibleCanvasContrast } from "../../lib/image/visibility";
import type { OcrAnswers, OcrOp } from "../../model/ops";
import type { ProgressCb } from "../../model/types";
import { ensureConfigs } from "../cache/config";
import type { FetchResourceEnv } from "../cache/opfs";
import { detectLines } from "../ort/deim";
import { runParseqInference } from "../ort/parseq";

export interface OcrRuntimeEnv {
  readonly canvas: HTMLCanvasElement;
  readonly fetchTimeoutMs: number;
  readonly jobTimeoutMs: number;
  readonly onProgress?: ProgressCb | undefined;
  readonly isCancelled?: (() => boolean) | undefined;
}

const fetchCoeffect = needing<OcrRuntimeEnv>()(["fetchTimeoutMs"], ({ fetchTimeoutMs }) => ({
  timeoutMs: fetchTimeoutMs,
}));

const deadlineCoeffect = needing<OcrRuntimeEnv>()(["jobTimeoutMs"], ({ jobTimeoutMs }) => ({
  deadlineAt: Date.now() + jobTimeoutMs,
}));

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

async function catchAsResult<T>(task: () => Promise<T>): Promise<Result<T, string>> {
  try {
    return ok(await task());
  } catch (error: unknown) {
    if (isAbortError(error)) {
      throw error;
    }
    return err(error instanceof Error ? error.message : String(error));
  }
}

export function createOrtOcrInterpreter(env: OcrRuntimeEnv): AsyncHandler<OcrOp, OcrAnswers> {
  const { canvas, onProgress, isCancelled } = env;
  const fetchEnv: FetchResourceEnv = fetchCoeffect.project(env);
  const { deadlineAt } = deadlineCoeffect.project(env);

  return {
    DetectDarkBackground: () => Promise.resolve(detectDarkBackground(canvas)),
    HasVisibleContent: () => Promise.resolve(hasVisibleCanvasContrast(canvas)),
    EnsureConfigs: () =>
      catchAsResult(async () => {
        await ensureConfigs(fetchEnv);
        return undefined;
      }),
    DetectLines: ({ invertDark }) =>
      catchAsResult(() => detectLines(canvas, invertDark, onProgress, fetchEnv)),
    RunParseq: (op) =>
      catchAsResult(() =>
        runParseqInference({
          sourceCanvas: canvas,
          modelKey: op.modelKey,
          box: op.box,
          isVertical: op.isVertical,
          pad: op.pad,
          invertDark: op.invertDark,
          normalizeContrast: op.normalizeContrast,
          onProgress,
          fetchEnv,
        }),
      ),
    ReportProgress: ({ status, progress }) => {
      onProgress?.(status, progress);
      return Promise.resolve(undefined);
    },
    YieldFrame: () =>
      new Promise((resolve) => {
        setTimeout(() => resolve(undefined), 0);
      }),
    CheckAbort: () => {
      if (isCancelled && isCancelled()) {
        const abortErr = new Error("cancelled");
        abortErr.name = "AbortError";
        return Promise.reject(abortErr);
      }
      if (Date.now() > deadlineAt) {
        return Promise.reject(
          new Error("OCR処理がタイムアウトしました。範囲を絞って再度お試しください"),
        );
      }
      return Promise.resolve(undefined);
    },
  };
}
