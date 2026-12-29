import type { OcrResultResponse, RunningJob } from "../../../entities/ocr";
import { isOffscreenSender, isOwnExtensionSender } from "../../../shared/api";
import { createId } from "../../../shared/lib/id";
import {
  asJobId,
  clampRatio,
  isValidRect,
  toNonEmptyText,
  toSafeImageDataUrl,
  ZERO_RATIO,
  type JobId,
  type Ratio,
} from "../../../shared/model";
import { appendClip } from "../../api/background/clip";
import { ensureOffscreenDocument } from "../../api/background/offscreen";
import { initBackgroundSessionAccess, saveRunningJobs } from "../../api/background/session";
import {
  clearActiveOverlayTab,
  toggleClipboardOnTab,
  triggerOcrOnTab,
} from "../../api/background/tab";
import type { RuntimeMessage } from "../../model/messages";

interface ActiveJob {
  readonly id: JobId;
  readonly tabId?: number | undefined;
  status: string;
  progress: Ratio;
  thumb: string;
  cancelled: boolean;
}

const activeJobs = new Map<string, ActiveJob>();

initBackgroundSessionAccess();

function syncRunningJobs(): void {
  const list: RunningJob[] = [];
  for (const job of activeJobs.values()) {
    if (!job.cancelled) {
      list.push({
        id: job.id,
        status: job.status,
        progress: job.progress,
        thumb: job.thumb,
      });
    }
  }
  saveRunningJobs(list);
}

function handleProgressMessage(
  msg: Extract<RuntimeMessage, { readonly type: "ocr:progress" }>,
): void {
  const job = activeJobs.get(msg.jobId);
  if (!job || job.cancelled) {
    return;
  }
  job.status = msg.status || "OCR認識中...";
  job.progress = clampRatio(typeof msg.progress === "number" ? msg.progress : 0);
  if (msg.thumb) {
    const safeThumb = toSafeImageDataUrl(msg.thumb);
    if (safeThumb) {
      job.thumb = safeThumb;
    }
  }
  syncRunningJobs();
  if (msg.tabId !== undefined) {
    void chrome.tabs
      .sendMessage(msg.tabId, {
        type: "ocr:progress",
        jobId: msg.jobId,
        status: job.status,
        progress: job.progress,
      })
      .catch(() => {});
  }
}

function handleCancelMessage(
  msg: Extract<RuntimeMessage, { readonly type: "ocr:cancel" }>,
  senderTabId?: number,
): number {
  const targets: string[] = [];
  for (const [id, job] of activeJobs.entries()) {
    if (job.cancelled) {
      continue;
    }
    if (msg.jobId && id !== msg.jobId) {
      continue;
    }
    if (!msg.jobId && senderTabId !== undefined && job.tabId !== senderTabId) {
      continue;
    }
    job.cancelled = true;
    targets.push(id);
  }
  if (targets.length > 0) {
    syncRunningJobs();
  }
  for (const cancelJobId of targets) {
    void chrome.runtime
      .sendMessage({ target: "offscreen", type: "ocr:cancel", jobId: cancelJobId })
      .catch(() => {});
  }
  return targets.length;
}

async function runCaptureFlow(
  msg: Extract<RuntimeMessage, { readonly type: "ocr:capture" }>,
  jobId: JobId,
  tabId: number | undefined,
  windowId: number | undefined,
): Promise<OcrResultResponse> {
  if (tabId === undefined || windowId === undefined) {
    return { kind: "error", error: "タブ情報を取得できませんでした" };
  }
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  void chrome.tabs.sendMessage(tabId, { type: "ocr:captured", jobId }).catch(() => {});
  await ensureOffscreenDocument();
  return await chrome.runtime.sendMessage<RuntimeMessage, OcrResultResponse>({
    target: "offscreen",
    type: "ocr:run",
    jobId,
    dataUrl,
    rect: msg.rect,
    dpr: msg.dpr,
    dir: msg.dir,
    tabId,
  });
}

chrome.action.onClicked.addListener((tab) => {
  void triggerOcrOnTab(tab);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "start_ocr" && command !== "open_clipboard") {
    return;
  }
  void (async (): Promise<void> => {
    let targetTab: chrome.tabs.Tab | undefined = tab;
    if (!targetTab?.id) {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      targetTab = active;
    }
    if (!targetTab) {
      return;
    }
    if (command === "start_ocr") {
      await triggerOcrOnTab(targetTab);
    } else {
      await toggleClipboardOnTab(targetTab);
    }
  })();
});

function handleCaptureMessage(
  msg: Extract<RuntimeMessage, { readonly type: "ocr:capture" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: OcrResultResponse) => void,
): boolean {
  if (!isValidRect(msg.rect)) {
    sendResponse({ kind: "error", error: "選択範囲が不正です" } satisfies OcrResultResponse);
    return false;
  }
  const tabId = sender.tab?.id;
  const windowId = sender.tab?.windowId;
  const jobId = asJobId(msg.jobId || createId());
  const hasExisting = Array.from(activeJobs.values()).some((j) => !j.cancelled);

  activeJobs.set(jobId, {
    id: jobId,
    tabId,
    status: hasExisting ? "待機中..." : "OCRを準備中...",
    progress: ZERO_RATIO,
    thumb: "",
    cancelled: false,
  });
  syncRunningJobs();
  clearActiveOverlayTab(tabId);

  void runCaptureFlow(msg, jobId, tabId, windowId)
    .then(async (res) => {
      const job = activeJobs.get(jobId);
      const wasCancelled = Boolean(res.kind === "cancelled" || job?.cancelled);
      activeJobs.delete(jobId);
      syncRunningJobs();

      if (wasCancelled) {
        sendResponse({ kind: "cancelled" } satisfies OcrResultResponse);
        return;
      }
      if (res.kind === "ok") {
        const text = toNonEmptyText(res.text);
        if (text.kind === "just") {
          await appendClip(text.value, res.thumb);
        }
      }
      sendResponse(res);
    })
    .catch((err: unknown) => {
      activeJobs.delete(jobId);
      syncRunningJobs();
      sendResponse({
        kind: "error",
        error: err instanceof Error ? err.message : String(err),
      } satisfies OcrResultResponse);
    });

  return true;
}

chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender) || !msg || typeof msg !== "object") {
    return false;
  }

  if (msg.type === "ocr:progress" && msg.target === "background") {
    if (!isOffscreenSender(sender)) {
      return false;
    }
    handleProgressMessage(msg);
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "ocr:warm" && !msg.target) {
    void ensureOffscreenDocument()
      .then(() => chrome.runtime.sendMessage({ target: "offscreen", type: "ocr:warm" }))
      .catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "clipboard:write" && !msg.target) {
    void ensureOffscreenDocument()
      .then(() =>
        chrome.runtime.sendMessage<RuntimeMessage, { ok?: boolean } | undefined>({
          target: "offscreen",
          type: "clipboard:write",
          text: msg.text,
        }),
      )
      .then((res) => sendResponse(res ?? { ok: false }))
      .catch((err: unknown) =>
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
    return true;
  }

  if (msg.type === "ocr:cancel" && !msg.target) {
    const cancelledCount = handleCancelMessage(msg, sender.tab?.id);
    sendResponse({ ok: true, cancelledCount });
    return false;
  }

  if (msg.type === "ocr:capture") {
    return handleCaptureMessage(msg, sender, sendResponse);
  }

  return false;
});
