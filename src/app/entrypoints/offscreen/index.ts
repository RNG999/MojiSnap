import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import { recognizeNdlOcr, warmNdlOcr } from "../../../features/ocr";
import { isOwnExtensionSender, startProgram } from "../../../shared/api";
import {
  asJobId,
  isValidRect,
  maybe,
  toNonEmptyText,
  type CaptureScale,
  type JobId,
  type Rect,
} from "../../../shared/model";
import { sendOffscreenToBg } from "../../api/channels";
import { createThumbnailDataUrl, cropImage } from "../../api/offscreen/canvas";
import { copyInOffscreen } from "../../api/offscreen/clipboard";
import type { BgToOffscreenMsg } from "../../model/messages";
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
    if (thumb) {
      offscreenProgram.dispatch({ kind: "ThumbnailReady", jobId, tabId, thumb });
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
      { kind: "ok", text: "", copied: false, thumb: "" },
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

chrome.runtime.onMessage.addListener((msg: BgToOffscreenMsg, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender) || !msg || typeof msg !== "object") {
    return false;
  }
  if (msg.target !== "offscreen") {
    return false;
  }

  if (msg.type === "ocr:cancel") {
    offscreenProgram.dispatch({ kind: "CancelReceived", jobId: asJobId(msg.jobId) });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "ocr:warm") {
    void warmNdlOcr().catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "clipboard:write") {
    sendResponse({ ok: copyInOffscreen(msg.text) });
    return false;
  }

  if (msg.type !== "ocr:run") {
    return false;
  }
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
});
