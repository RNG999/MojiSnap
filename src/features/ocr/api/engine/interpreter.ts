import { settle } from "../../../../shared/api";
import type { OcrStepFailure } from "../../../../entities/ocr";
import { err, type AsyncHandler, type Result } from "../../../../shared/model";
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
  readonly Date: { readonly now: () => number };
  readonly setTimeout: (handler: () => void, ms: number) => unknown;
  readonly onProgress: ProgressCallback;
  readonly isCancelled: () => boolean;
}

type Needs<Key extends keyof OcrRuntimeEnv> = Pick<OcrRuntimeEnv, Key>;
type SessionNeeds = "fetchEnv" | "ort" | "wasm" | "document" | "scratch" | "sessions" | "vocab";

/**
 * Runs one step. A failure the step foresaw comes back as it is; a rejection, which is one it did
 * not foresee, comes back as `failed` with its message.
 */
async function settleStep<T>(
  task: () => Promise<Result<T, OcrStepFailure>>,
): Promise<Result<T, OcrStepFailure>> {
  const settled = await settle(task);
  return settled.ok ? settled.value : err({ kind: "failed", message: settled.error });
}

export const ortOcrHandlers = {
  DetectDarkBackground: (_op, { canvas, ...env }: Needs<"canvas" | "document" | "scratch">) =>
    detectDarkBackground(canvas, env),
  HasVisibleContent: (_op, { canvas, ...env }: Needs<"canvas" | "document" | "scratch">) =>
    hasVisibleCanvasContrast(canvas, env),
  EnsureVocab: (_op, { vocab, fetchEnv }: Needs<"vocab" | "fetchEnv">) =>
    settleStep(() => ensureVocab(vocab, fetchEnv)),
  DetectLines: (
    { invertDark },
    { canvas, onProgress, ...env }: Needs<"canvas" | "onProgress" | SessionNeeds>,
  ) => settleStep(() => detectLines(canvas, invertDark, onProgress, env)),
  RunParseq: (op, { canvas, onProgress, ...env }: Needs<"canvas" | "onProgress" | SessionNeeds>) =>
    settleStep(() =>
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
  YieldToEventLoop: (_op, { setTimeout }: Needs<"setTimeout">) =>
    new Promise<undefined>((resolve) => {
      setTimeout(() => resolve(undefined), 0);
    }),
  ReadCancelled: (_op, { isCancelled }: Needs<"isCancelled">) => isCancelled(),
  ReadNow: (_op, { Date }: Needs<"Date">) => Date.now(),
} as const satisfies AsyncHandler<OcrSignature, never>;
