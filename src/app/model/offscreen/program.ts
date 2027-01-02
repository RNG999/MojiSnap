import type { AssetFailureReason, OcrFailure, OcrResultResponse } from "../../../entities/ocr";
import { jobCallNo } from "../../../entities/messaging";
import {
  bind,
  Effect,
  handle,
  just,
  matchKind,
  nothing,
  createWire,
  performedWith,
  pure,
  toNonEmptyText,
  type JobId,
  type Maybe,
  type Result,
} from "../../../shared/model";
import type { OffscreenCmd, OffscreenCmdSignature } from "./cmd";
import type { OffscreenMsg } from "./msg";
import {
  jobPerform,
  offscreenPerform,
  type JobEffect,
  type JobSignature,
  type OcrRunRequest,
  type OffscreenEffect,
  type OffscreenSignature,
} from "./signature";

const THUMBNAIL_STATUS = "レイアウト解析中...";
const CANCELLED: OcrResultResponse = { kind: "cancelled" };

type CmdProgram = OffscreenEffect<Maybe<OffscreenMsg>>;

const endJob = (response: OcrResultResponse): JobEffect<never> =>
  jobPerform({ kind: "EndJob", response });

const TIMED_OUT = "OCR処理がタイムアウトしました。範囲を絞って再度お試しください";

const ASSET_UNAVAILABLE_MESSAGES: Readonly<Record<AssetFailureReason, (file: string) => string>> = {
  fetchTimedOut: (file) =>
    `モデル・設定（${file}）の取得がタイムアウトしました。ネットワーク接続を確認してください`,
  hashMismatch: (file) => `アセット（${file}）の SHA-256 整合性検証に失敗しました`,
  fetchFailed: (file) =>
    `モデル・設定（${file}）の取得に失敗しました。ネットワーク接続を確認してください`,
};

/** The reply a job ends with when its recognition gave no text. */
const failureReply = (failure: OcrFailure): OcrResultResponse =>
  matchKind(failure, {
    cancelled: () => CANCELLED,
    timedOut: () => ({ kind: "error", error: TIMED_OUT }),
    assetUnavailable: ({ file, reason }) => ({
      kind: "error",
      error: ASSET_UNAVAILABLE_MESSAGES[reason](file),
    }),
    failed: ({ message }) => ({ kind: "error", error: message }),
  });

/** The value of a result, or the end of the job with its error. */
function valueOrEnd<A>(result: Result<A, string>): JobEffect<A> {
  return result.ok ? pure(result.value) : endJob({ kind: "error", error: result.error });
}

function recognizeRegion({
  jobId,
  dataUrl,
  rect,
  scale,
  writingMode,
  tabId,
}: OcrRunRequest): JobEffect<OcrResultResponse> {
  const endIfCancelled = bind(jobPerform({ kind: "ReadJobCancelled", jobId }), (cancelled) =>
    cancelled ? endJob(CANCELLED) : pure<JobSignature, undefined>(undefined),
  );
  return Effect.gen(function* () {
    yield* endIfCancelled;
    const cropped = yield* jobPerform({ kind: "CropImage", jobId, dataUrl, rect, scale });
    yield* endIfCancelled;
    const thumb = yield* valueOrEnd(cropped);
    if (thumb.kind === "just") {
      yield* jobPerform({
        target: "background",
        kind: "ocr:progress",
        jobId,
        tabId,
        status: THUMBNAIL_STATUS,
        progress: 0,
        thumb,
      });
    }
    const recognized = yield* jobPerform({ kind: "RecognizeText", jobId, writingMode });
    yield* endIfCancelled;
    const text = toNonEmptyText(
      recognized.ok ? recognized.value : yield* endJob(failureReply(recognized.error)),
    );
    if (text.kind === "nothing") {
      return { kind: "ok", text: "", copied: false, thumb: nothing() };
    }
    const copied = yield* jobPerform({ kind: "CopyText", text: text.value });
    return { kind: "ok", text: text.value, copied, thumb };
  });
}

function finishJob(jobId: JobId, response: OcrResultResponse): CmdProgram {
  return Effect.gen(function* () {
    yield* offscreenPerform({ kind: "ReleaseJob", jobId });
    yield* offscreenPerform({ kind: "Reply", callNo: jobCallNo(jobId), response });
    return just({ kind: "JobFinished", jobId });
  });
}

/**
 * Runs a job's body and then finishes the job, once, wherever the body ends: its `return` and
 * its `EndJob` lead to the same `finishJob`, as the clauses of a `finally` do (Ahman & Bauer,
 * "Runners in Action", ESOP 2020, section 3.2). A body a handler stops is finished by
 * `offscreenKilledProgram`.
 */
function finishingJob(jobId: JobId, body: JobEffect<OcrResultResponse>): CmdProgram {
  const finish = (response: OcrResultResponse): CmdProgram => finishJob(jobId, response);
  return handle<JobSignature, "EndJob", OffscreenSignature, OcrResultResponse, Maybe<OffscreenMsg>>(
    body,
    finish,
    {
      EndJob: ({ response }) => finish(response),
    },
  );
}

function runOcrJob({ request }: Extract<OffscreenCmd, { readonly kind: "RunOcrJob" }>): CmdProgram {
  return finishingJob(request.jobId, recognizeRegion(request));
}

function writeSystemClipboard({
  callNo,
  text,
}: Extract<OffscreenCmd, { readonly kind: "WriteSystemClipboard" }>): CmdProgram {
  return Effect.gen(function* () {
    const ok = yield* offscreenPerform({ kind: "CopyText", text });
    yield* offscreenPerform({ kind: "Reply", callNo, response: { ok } });
    return nothing();
  });
}

const performed = performedWith<OffscreenSignature, Maybe<OffscreenMsg>>(nothing());

export const offscreenCmdProgram: (cmd: OffscreenCmd) => CmdProgram = createWire<
  OffscreenCmdSignature,
  OffscreenSignature
>({
  RunOcrJob: runOcrJob,
  WriteSystemClipboard: writeSystemClipboard,
  CancelJob: performed,
  Reply: performed,
  "ocr:progress": performed,
  WarmOcrEngine: performed,
});

const ended = (): CmdProgram => pure(nothing());

/** What is run in place of a command's program when a handler stopped it: the job or the call it held is still ended. */
export const offscreenKilledProgram = (signal: string): ((cmd: OffscreenCmd) => CmdProgram) =>
  createWire<OffscreenCmdSignature, OffscreenSignature>({
    RunOcrJob: ({ request }) => finishJob(request.jobId, { kind: "error", error: signal }),
    WriteSystemClipboard: ({ callNo }) =>
      performed({ kind: "Reply", callNo, response: { ok: false } }),
    CancelJob: ended,
    Reply: ended,
    "ocr:progress": ended,
    WarmOcrEngine: ended,
  });
