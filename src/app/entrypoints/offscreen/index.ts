import {
  recognizeNdlOcr,
  warmNdlOcr,
  type DirMode,
  type OcrResultResponse,
} from "../../../entities/ocr";
import { isOwnExtensionSender } from "../../../shared/api";
import {
  isValidRect,
  just,
  maybe,
  nothing,
  toNonEmptyText,
  type Maybe,
  type Rect,
} from "../../../shared/model";
import { createThumbnailDataUrl, cropImage } from "../../api/offscreen/canvas";
import { copyInOffscreen } from "../../api/offscreen/clipboard";
import type { BgToOffscreenMsg, OffscreenToBgMsg } from "../../model/messages";

const MAX_DATA_URL_LENGTH = 40 * 1024 * 1024;

let currentTabId: Maybe<number> = nothing();
let currentJobId: Maybe<string> = nothing();
const cancelledJobIds = new Set<string>();
let lastProgressSentAt = 0;
let lastProgressStatus = "";
let jobQueue: Promise<unknown> = Promise.resolve();

function reportProgress(status: string, progress: number): void {
  if (
    currentTabId.kind === "nothing" ||
    currentJobId.kind === "nothing" ||
    cancelledJobIds.has(currentJobId.value)
  ) {
    return;
  }
  const nextStatus = status || "OCR処理中...";
  const now = Date.now();
  if (
    nextStatus === lastProgressStatus &&
    progress > 0 &&
    progress < 1 &&
    now - lastProgressSentAt < 100
  ) {
    return;
  }
  lastProgressSentAt = now;
  lastProgressStatus = nextStatus;

  void chrome.runtime
    .sendMessage<OffscreenToBgMsg>({
      target: "background",
      type: "ocr:progress",
      jobId: currentJobId.value,
      tabId: currentTabId.value,
      status: nextStatus,
      progress,
    })
    .catch(() => {});
}

async function runOcrJob(params: {
  readonly jobId: string;
  readonly dataUrl: string;
  readonly rect: Rect;
  readonly dpr: number;
  readonly dir: DirMode;
  readonly tabId: number;
}): Promise<OcrResultResponse> {
  const { jobId, dataUrl, rect, dpr, dir, tabId } = params;
  currentTabId = just(tabId);
  currentJobId = just(jobId);
  lastProgressSentAt = 0;
  lastProgressStatus = "";
  const isCancelled = (): boolean => cancelledJobIds.has(jobId);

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
      void chrome.runtime
        .sendMessage<OffscreenToBgMsg>({
          target: "background",
          type: "ocr:progress",
          jobId,
          tabId,
          status: "レイアウト解析中...",
          progress: 0,
          thumb,
        })
        .catch(() => {});
    }
    const text = await recognizeNdlOcr(canvas, dir, reportProgress, isCancelled);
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
    cancelledJobIds.delete(jobId);
    currentTabId = nothing();
    currentJobId = nothing();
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
    cancelledJobIds.add(msg.jobId);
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
    .then(() => runOcrJob(msg))
    .catch((err: unknown): OcrResultResponse => ({
      kind: "error",
      error: err instanceof Error ? err.message : String(err),
    }));
  jobQueue = next;
  void next.then(sendResponse);
  return true;
});
