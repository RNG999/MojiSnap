import { recognizeNdlOcr, warmNdlOcr } from "../../entities/ocr";
import type { DirMode, OcrResultResponse, Rect, RuntimeMessage } from "../../shared/api";

let currentTabId: number | null = null;
let currentJobId: string | null = null;
const cancelledJobIds = new Set<string>();
let lastProgressSentAt = 0;
let lastProgressStatus = "";
let jobQueue: Promise<unknown> = Promise.resolve();

function reportProgress(status: string, progress: number): void {
  if (currentTabId === null || currentJobId === null) {
    return;
  }
  if (cancelledJobIds.has(currentJobId)) {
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
    .sendMessage({
      target: "background",
      type: "ocr:progress",
      jobId: currentJobId,
      tabId: currentTabId,
      status: nextStatus,
      progress,
    })
    .catch(() => {});
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.addEventListener("load", () => resolve(img), { once: true });
    img.addEventListener(
      "error",
      () => reject(new Error("スクリーンショットの読み込みに失敗しました")),
      { once: true },
    );
    img.src = dataUrl;
  });
}

async function cropImage(dataUrl: string, rect: Rect, dpr: number): Promise<HTMLCanvasElement> {
  const img = await loadImage(dataUrl);
  const scale = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;

  const sx = Math.max(0, Math.round(rect.x * scale));
  const sy = Math.max(0, Math.round(rect.y * scale));
  const sw = Math.min(img.naturalWidth - sx, Math.round(rect.width * scale));
  const sh = Math.min(img.naturalHeight - sy, Math.round(rect.height * scale));

  if (sw <= 0 || sh <= 0) {
    throw new Error("選択範囲が画像領域外です");
  }

  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("2D Canvas コンテキストを取得できませんでした");
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas;
}

function createThumbnailDataUrl(sourceCanvas: HTMLCanvasElement, maxEdge = 960): string {
  try {
    const sw = sourceCanvas.width;
    const sh = sourceCanvas.height;
    if (sw <= 0 || sh <= 0) {
      return "";
    }
    const scale = Math.min(1, maxEdge / Math.max(sw, sh));
    const tw = Math.max(1, Math.round(sw * scale));
    const th = Math.max(1, Math.round(sh * scale));
    const thumb = document.createElement("canvas");
    thumb.width = tw;
    thumb.height = th;
    const ctx = thumb.getContext("2d");
    if (!ctx) {
      return "";
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sourceCanvas, 0, 0, tw, th);
    return thumb.toDataURL("image/jpeg", 0.78);
  } catch {
    return "";
  }
}

function copyInOffscreen(text: string): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.cssText = "position: fixed; left: -9999px; top: 0;";
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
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
  currentTabId = tabId;
  currentJobId = jobId;
  lastProgressSentAt = 0;
  lastProgressStatus = "";
  const isCancelled = (): boolean => cancelledJobIds.has(jobId);

  try {
    if (isCancelled()) {
      return { ok: false, cancelled: true };
    }
    const canvas = await cropImage(dataUrl, rect, dpr);
    if (isCancelled()) {
      return { ok: false, cancelled: true };
    }
    const thumb = createThumbnailDataUrl(canvas);
    if (thumb) {
      void chrome.runtime
        .sendMessage({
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
      return { ok: false, cancelled: true };
    }
    const trimmed = text.trim();
    const copied = trimmed ? copyInOffscreen(trimmed) : false;
    return { ok: true, text: trimmed, copied, thumb: trimmed ? thumb : "" };
  } catch (err: unknown) {
    if ((err instanceof Error && err.name === "AbortError") || isCancelled()) {
      return { ok: false, cancelled: true };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    cancelledJobIds.delete(jobId);
    currentTabId = null;
    currentJobId = null;
  }
}

chrome.runtime.onMessage.addListener((msg: RuntimeMessage, _sender, sendResponse) => {
  if (!("target" in msg) || msg.target !== "offscreen") {
    return false;
  }

  if (msg.type === "ocr:cancel") {
    if (msg.jobId) {
      cancelledJobIds.add(msg.jobId);
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "ocr:warm") {
    void warmNdlOcr().catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "clipboard:write") {
    const copied = copyInOffscreen(msg.text);
    sendResponse({ ok: copied });
    return false;
  }

  if (msg.type !== "ocr:run") {
    return false;
  }

  const next = jobQueue
    .then(() => runOcrJob(msg))
    .catch((err: unknown): OcrResultResponse => ({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    }));
  jobQueue = next;
  void next.then(sendResponse);
  return true;
});
