import type { OcrResultResponse } from "../../../entities/ocr";
import { jobCallNo } from "../../../entities/messaging";
import {
  Effect,
  just,
  nothing,
  createWire,
  performedWith,
  toNonEmptyText,
  type Maybe,
} from "../../../shared/model";
import type { OffscreenCmd, OffscreenCmdSignature } from "./cmd";
import type { OffscreenMsg } from "./msg";
import {
  offscreenPerform,
  type OcrRunRequest,
  type OffscreenEffect,
  type OffscreenSignature,
} from "./signature";

const THUMBNAIL_STATUS = "レイアウト解析中...";
const CANCELLED: OcrResultResponse = { kind: "cancelled" };

type CmdProgram = OffscreenEffect<Maybe<OffscreenMsg>>;

function recognizeRegion({
  jobId,
  dataUrl,
  rect,
  scale,
  dir,
  tabId,
}: OcrRunRequest): OffscreenEffect<OcrResultResponse> {
  const cancelled = offscreenPerform({ kind: "ReadJobCancelled", jobId });
  return Effect.gen(function* () {
    if (yield* cancelled) {
      return CANCELLED;
    }
    const cropped = yield* offscreenPerform({ kind: "CropImage", jobId, dataUrl, rect, scale });
    if (yield* cancelled) {
      return CANCELLED;
    }
    if (!cropped.ok) {
      return { kind: "error", error: cropped.error };
    }
    const thumb = cropped.value;
    if (thumb.kind === "just") {
      yield* offscreenPerform({
        kind: "SendProgressToBackground",
        message: {
          target: "background",
          kind: "ocr:progress",
          jobId,
          tabId,
          status: THUMBNAIL_STATUS,
          progress: 0,
          thumb,
        },
      });
    }
    const recognized = yield* offscreenPerform({ kind: "RecognizeText", jobId, dir });
    if (yield* cancelled) {
      return CANCELLED;
    }
    if (!recognized.ok) {
      return { kind: "error", error: recognized.error };
    }
    const text = toNonEmptyText(recognized.value);
    if (text.kind === "nothing") {
      return { kind: "ok", text: "", copied: false, thumb: nothing() };
    }
    const copied = yield* offscreenPerform({ kind: "CopyText", text: text.value });
    return { kind: "ok", text: text.value, copied, thumb };
  });
}

function runOcrJob({ request }: Extract<OffscreenCmd, { readonly kind: "RunOcrJob" }>): CmdProgram {
  const { jobId } = request;
  return Effect.gen(function* () {
    const response = yield* recognizeRegion(request);
    yield* offscreenPerform({ kind: "ReleaseJob", jobId });
    yield* offscreenPerform({ kind: "Reply", callNo: jobCallNo(jobId), response });
    return just({ kind: "JobFinished", jobId });
  });
}

function writeClipboard({
  callNo,
  text,
}: Extract<OffscreenCmd, { readonly kind: "WriteClipboard" }>): CmdProgram {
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
  WriteClipboard: writeClipboard,
  CancelJob: performed,
  Reply: performed,
  SendProgressToBackground: performed,
  WarmOcrEngine: performed,
});
