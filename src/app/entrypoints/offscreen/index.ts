import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import { recognizeNdlOcr, warmNdlOcr } from "../../../features/ocr";
import { isOwnExtensionSender, startProgram } from "../../../shared/api";
import {
  asJobId,
  isValidRect,
  matchKind,
  matchKindWithReply,
  maybe,
  nothing,
  toNonEmptyText,
  type CaptureScale,
  type JobId,
  type Rect,
} from "../../../shared/model";
import { sendOffscreenToBg } from "../../api/channels";
import { createThumbnailDataUrl, cropImage } from "../../api/offscreen/canvas";
import { copyInOffscreen } from "../../api/offscreen/clipboard";
import {
  parseBgToOffscreenMsg,
  type BgToOffscreenMsg,
  type BgToOffscreenResponses,
} from "../../model/messages";
import { INITIAL_OFFSCREEN_MODEL } from "../../model/offscreen/state";
import { updateOffscreen } from "../../model/offscreen/update";

const MAX_DATA_URL_LENGTH = 40 * 1024 * 1024;

let jobQueue: Promise<unknown> = Promise.resolve();

const offscreenProgram = startProgram({
  init: [INITIAL_OFFSCREEN_MODEL, []],
  update: updateOffscreen,
  interpreter: {
    SendProgressToBg: ({ message }) => {
      void sendOffscreenToBg(message).catch(() => {});
    },
  },
});

function isJobCancelled(jobId: JobId): boolean {
  return offscreenProgram.getState().cancelledJobIds.includes(jobId);
}

async function runOcrJob(params: {
  readonly jobId: JobId;
  readonly dataUrl: string;
  readonly rect: Rect;
  readonly scale: CaptureScale;
  readonly dir: DirMode;
  readonly tabId: number;
}): Promise<OcrResultResponse> {
  const { jobId, dataUrl, rect, scale, dir, tabId } = params;
  offscreenProgram.dispatch({ kind: "JobStarted", jobId, tabId });
  const isCancelled = (): boolean => isJobCancelled(jobId);

  try {
    if (isCancelled()) {
      return { kind: "cancelled" };
    }
    const canvas = await cropImage(dataUrl, rect, scale);
    if (isCancelled()) {
      return { kind: "cancelled" };
    }
    const thumb = createThumbnailDataUrl(canvas);
    if (thumb.kind === "just") {
      offscreenProgram.dispatch({ kind: "ThumbnailReady", jobId, tabId, thumb: thumb.value });
    }
    const text = await recognizeNdlOcr(
      canvas,
      dir,
      (status, progress) =>
        offscreenProgram.dispatch({ kind: "ProgressEmitted", status, progress, now: Date.now() }),
      isCancelled,
    );
    if (isCancelled()) {
      return { kind: "cancelled" };
    }
    return maybe<string, OcrResultResponse>(
      { kind: "ok", text: "", copied: false, thumb: nothing() },
      (nonEmpty) => ({
        kind: "ok",
        text: nonEmpty,
        copied: copyInOffscreen(nonEmpty),
        thumb,
      }),
      toNonEmptyText(text),
    );
  } catch (err: unknown) {
    if ((err instanceof Error && err.name === "AbortError") || isCancelled()) {
      return { kind: "cancelled" };
    }
    return { kind: "error", error: err instanceof Error ? err.message : String(err) };
  } finally {
    offscreenProgram.dispatch({ kind: "JobFinished", jobId });
  }
}

function handleRunMessage(
  msg: Extract<BgToOffscreenMsg, { readonly kind: "ocr:run" }>,
  sendResponse: (response: BgToOffscreenResponses["ocr:run"]) => void,
): boolean {
  if (
    !msg.dataUrl.startsWith("data:image/png;base64,") ||
    msg.dataUrl.length > MAX_DATA_URL_LENGTH ||
    !isValidRect(msg.rect)
  ) {
    sendResponse({
      kind: "error",
      error: "OCR 入力データが不正です",
    } satisfies OcrResultResponse);
    return false;
  }

  const next = jobQueue
    .then(() => runOcrJob({ ...msg, jobId: asJobId(msg.jobId) }))
    .catch((err: unknown): OcrResultResponse => ({
      kind: "error",
      error: err instanceof Error ? err.message : String(err),
    }));
  jobQueue = next;
  void next.then(sendResponse);
  return true;
}

function handleMessage(msg: BgToOffscreenMsg, sendResponse: (response: unknown) => void): boolean {
  return matchKindWithReply<BgToOffscreenMsg, BgToOffscreenResponses, boolean>(msg, sendResponse, {
    "ocr:cancel": ({ jobId }, reply) => {
      offscreenProgram.dispatch({ kind: "CancelReceived", jobId: asJobId(jobId) });
      reply({ ok: true });
      return false;
    },
    "ocr:warm": (_warm, reply) => {
      void warmNdlOcr().catch(() => {});
      reply({ ok: true });
      return false;
    },
    "clipboard:write": ({ text }, reply) => {
      reply({ ok: copyInOffscreen(text) });
      return false;
    },
    "ocr:run": (run, reply) => handleRunMessage(run, reply),
  });
}

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender)) {
    return false;
  }
  return matchKind(parseBgToOffscreenMsg(raw), {
    just: ({ value }) => handleMessage(value, sendResponse),
    nothing: () => false,
  });
});
