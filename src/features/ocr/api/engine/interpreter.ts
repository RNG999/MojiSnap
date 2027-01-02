import { err, ok, type AsyncHandler, type Result } from "../../../../shared/model";
import { detectDarkBackground, type CanvasEnv } from "../image/canvas";
import { hasVisibleCanvasContrast } from "../image/visibility";
import type { OcrSignature } from "../../model/signature";
import type { ProgressCallback } from "../../model/types";
import { ensureVocab, type VocabCache } from "../cache/vocab";
import type { FetchResourceEnv } from "../cache/opfs";
import { detectLines } from "../ort/deim";
import { runParseqInference } from "../ort/parseq";
import type { SessionEnv } from "../ort/session";

export interface OcrRuntimeEnv {
  readonly canvas: HTMLCanvasElement;
  readonly fetchEnv: FetchResourceEnv;
  readonly document: CanvasEnv["document"];
  readonly scratch: CanvasEnv["scratch"];
  readonly ort: SessionEnv["ort"];
  readonly wasm: SessionEnv["wasm"];
  readonly sessions: SessionEnv["sessions"];
  readonly vocab: VocabCache;
  readonly deadlineAt: number;
  readonly Date: { readonly now: () => number };
  readonly setTimeout: (handler: () => void, ms: number) => unknown;
  readonly onProgress: ProgressCallback;
  readonly isCancelled: () => boolean;
}

type Needs<Key extends keyof OcrRuntimeEnv> = Pick<OcrRuntimeEnv, Key>;
type SessionNeeds = "fetchEnv" | "ort" | "wasm" | "document" | "scratch" | "sessions" | "vocab";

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

export const ortOcrHandlers = {
  DetectDarkBackground: (_op, { canvas, ...env }: Needs<"canvas" | "document" | "scratch">) =>
    detectDarkBackground(canvas, env),
  HasVisibleContent: (_op, { canvas, ...env }: Needs<"canvas" | "document" | "scratch">) =>
    hasVisibleCanvasContrast(canvas, env),
  EnsureVocab: (_op, { vocab, fetchEnv }: Needs<"vocab" | "fetchEnv">) =>
    catchAsResult(async () => {
      await ensureVocab(vocab, fetchEnv);
      return undefined;
    }),
  DetectLines: (
    { invertDark },
    { canvas, onProgress, ...env }: Needs<"canvas" | "onProgress" | SessionNeeds>,
  ) => catchAsResult(() => detectLines(canvas, invertDark, onProgress, env)),
  RunParseq: (op, { canvas, onProgress, ...env }: Needs<"canvas" | "onProgress" | SessionNeeds>) =>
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
        env,
      }),
    ),
  ReportProgress: ({ status, progress }, { onProgress }: Needs<"onProgress">) => {
    onProgress(status, progress);
  },
  YieldFrame: (_op, { setTimeout }: Needs<"setTimeout">) =>
    new Promise<undefined>((resolve) => {
      setTimeout(() => resolve(undefined), 0);
    }),
  CheckAbort: (
    _op,
    { isCancelled, deadlineAt, Date }: Needs<"isCancelled" | "deadlineAt" | "Date">,
  ) => {
    if (isCancelled()) {
      const abortErr = new Error("cancelled");
      abortErr.name = "AbortError";
      return Promise.reject(abortErr);
    }
    if (Date.now() > deadlineAt) {
      return Promise.reject(
        new Error("OCR処理がタイムアウトしました。範囲を絞って再度お試しください"),
      );
    }
    return undefined;
  },
} as const satisfies AsyncHandler<OcrSignature, never>;
