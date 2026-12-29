import {
  recognizeNdlOcr,
  warmNdlOcr,
  type DirMode,
  type OcrResultResponse,
} from "../../../entities/ocr";
import { isOwnExtensionSender } from "../../../shared/api";
import {
  asJobId,
  isValidRect,
  matchKind,
  maybe,
  toNonEmptyText,
  type JobId,
  type Rect,
} from "../../../shared/model";
import { sendOffscreenToBg } from "../../api/channels";
import { createThumbnailDataUrl, cropImage } from "../../api/offscreen/canvas";
import { copyInOffscreen } from "../../api/offscreen/clipboard";
import type { BgToOffscreenMsg } from "../../model/messages";
import type { OffscreenCmd } from "../../model/offscreen/cmd";
import type { OffscreenMsg } from "../../model/offscreen/msg";
import { INITIAL_OFFSCREEN_MODEL, type OffscreenModel } from "../../model/offscreen/state";
import { updateOffscreen } from "../../model/offscreen/update";

const MAX_DATA_URL_LENGTH = 40 * 1024 * 1024;

let offscreenModel: OffscreenModel = INITIAL_OFFSCREEN_MODEL;
let jobQueue: Promise<unknown> = Promise.resolve();

function executeOffscreenCmd(cmd: OffscreenCmd): void {
  matchKind(cmd, {
    SendProgressToBg: ({ message }) => {
      void sendOffscreenToBg(message).catch(() => {});
    },
  });
}

function dispatchOffscreen(msg: OffscreenMsg): void {
  const [nextModel, cmds] = updateOffscreen(offscreenModel, msg);
  offscreenModel = nextModel;
  for (const cmd of cmds) {
    executeOffscreenCmd(cmd);
  }
}

function isJobCancelled(jobId: JobId): boolean {
  return offscreenModel.cancelledJobIds.includes(jobId);
}

async function runOcrJob(params: {
  readonly jobId: JobId;
  readonly dataUrl: string;
  readonly rect: Rect;
  readonly dpr: number;
  readonly dir: DirMode;
  readonly tabId: number;
}): Promise<OcrResultResponse> {
  const { jobId, dataUrl, rect, dpr, dir, tabId } = params;
  dispatchOffscreen({ kind: "JobStarted", jobId, tabId });
  const isCancelled = (): boolean => isJobCancelled(jobId);

  try {
    if (isCancelled()) {
      return { kind: "cancelled" };
    }
    const canvas = await cropImage(dataUrl, rect, dpr);
    if (isCancelled()) {
      return { kind: "cancelled" };
    }
    const thumb = createThumbnailDataUrl(canvas);
    if (thumb) {
      dispatchOffscreen({ kind: "ThumbnailReady", jobId, tabId, thumb });
    }
    const text = await recognizeNdlOcr(
      canvas,
      dir,
      (status, progress) =>
        dispatchOffscreen({ kind: "ProgressEmitted", status, progress, now: Date.now() }),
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
    dispatchOffscreen({ kind: "JobFinished", jobId });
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
    dispatchOffscreen({ kind: "CancelReceived", jobId: asJobId(msg.jobId) });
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
