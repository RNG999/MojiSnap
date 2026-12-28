import type { HistoryItem } from "../../entities/clip";
import type { RunningJob } from "../../entities/ocr";
import type { OcrResultResponse, RuntimeMessage } from "../../shared/api";
import {
  HISTORY_MAX_ITEMS,
  HISTORY_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
} from "../../shared/config";
import { createId } from "../../shared/lib";

const OFFSCREEN_PATH = "offscreen.html";

interface ActiveJob {
  readonly id: string;
  readonly tabId?: number;
  status: string;
  progress: number;
  thumb: string;
  cancelled: boolean;
}

let creatingOffscreen: Promise<void> | null = null;
let activeOverlayTabId: number | null = null;
const activeJobs = new Map<string, ActiveJob>();
let historyWriteQueue: Promise<void> = Promise.resolve();

void chrome.storage.session
  .setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" })
  .catch(() => {});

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
  void chrome.storage.session.set({ [RUNNING_JOBS_STORAGE_KEY]: list }).catch(() => {});
}

function appendHistory(text: string, thumb = ""): Promise<void> {
  const entry: HistoryItem = {
    id: createId(),
    text,
    thumb,
    createdAt: Date.now(),
  };
  historyWriteQueue = historyWriteQueue
    .then(async () => {
      const res = await chrome.storage.local.get(HISTORY_STORAGE_KEY);
      const list = Array.isArray(res[HISTORY_STORAGE_KEY])
        ? (res[HISTORY_STORAGE_KEY] as HistoryItem[])
        : [];
      const next = [...list, entry].slice(-HISTORY_MAX_ITEMS);
      await chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: next });
    })
    .catch(() => {});
  return historyWriteQueue;
}

async function ensureOffscreenDocument(): Promise<void> {
  const url = chrome.runtime.getURL(OFFSCREEN_PATH);
  const contexts = await chrome.runtime.getContexts({
    contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
    documentUrls: [url],
  });
  if (contexts.length > 0) {
    return;
  }

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.WORKERS, chrome.offscreen.Reason.CLIPBOARD],
      justification: "Run NDLOCR-Lite ONNX Runtime Web inference and copy OCR text to clipboard.",
    })
    .catch((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      if (!message.includes("single offscreen document")) {
        throw err;
      }
    });

  try {
    await creatingOffscreen;
  } finally {
    creatingOffscreen = null;
  }
}

function isInjectableUrl(url?: string): boolean {
  if (!url) {
    return false;
  }
  return /^(https?|file):/iu.test(url);
}

async function ensureContentScript(tab?: chrome.tabs.Tab): Promise<boolean> {
  if (!tab?.id) {
    return false;
  }
  if (tab.url && !isInjectableUrl(tab.url)) {
    return false;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });
    return true;
  } catch {
    return false;
  }
}

async function triggerOcrOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!(await ensureContentScript(tab)) || !tab.id) {
    return;
  }

  if (activeOverlayTabId !== null && activeOverlayTabId !== tab.id) {
    void chrome.tabs.sendMessage(activeOverlayTabId, { type: "ocr:close" }).catch(() => {});
    activeOverlayTabId = null;
  }

  try {
    const res = await chrome.tabs.sendMessage<RuntimeMessage, { open?: boolean } | undefined>(
      tab.id,
      {
        type: "ocr:toggle",
      },
    );
    activeOverlayTabId = res?.open ? tab.id : null;
  } catch {
    // 保護ページ等ではスキップ
  }
}

async function toggleClipboardOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!(await ensureContentScript(tab)) || !tab.id) {
    return;
  }
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "clipboard:toggle" });
  } catch {
    // 保護ページ等ではスキップ
  }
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
      const [active] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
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

chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
  if (msg.type === "ocr:progress" && msg.target === "background") {
    const job = activeJobs.get(msg.jobId);
    if (job && !job.cancelled) {
      job.status = msg.status || "OCR認識中...";
      job.progress = typeof msg.progress === "number" ? msg.progress : 0;
      if (msg.thumb) {
        job.thumb = msg.thumb;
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
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "ocr:warm" && !msg.target) {
    void ensureOffscreenDocument()
      .then(() =>
        chrome.runtime.sendMessage({
          target: "offscreen",
          type: "ocr:warm",
        }),
      )
      .catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "clipboard:write" && !msg.target) {
    void (async (): Promise<{ ok?: boolean } | undefined> => {
      await ensureOffscreenDocument();
      return await chrome.runtime.sendMessage<RuntimeMessage, { ok?: boolean } | undefined>({
        target: "offscreen",
        type: "clipboard:write",
        text: msg.text,
      });
    })()
      .then((res) => sendResponse(res ?? { ok: false }))
      .catch((err: unknown) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        }),
      );
    return true;
  }

  if (msg.type === "ocr:cancel" && !msg.target) {
    const senderTabId = sender.tab?.id;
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
        .sendMessage({
          target: "offscreen",
          type: "ocr:cancel",
          jobId: cancelJobId,
        })
        .catch(() => {});
    }
    sendResponse({ ok: true, cancelledCount: targets.length });
    return false;
  }

  if (msg.type === "ocr:capture") {
    const tabId = sender.tab?.id;
    const windowId = sender.tab?.windowId;
    const jobId = msg.jobId || createId();

    const hasExisting = Array.from(activeJobs.values()).some((j) => !j.cancelled);
    activeJobs.set(jobId, {
      id: jobId,
      tabId,
      status: hasExisting ? "待機中..." : "OCRを準備中...",
      progress: 0,
      thumb: "",
      cancelled: false,
    });
    syncRunningJobs();
    if (activeOverlayTabId === tabId) {
      activeOverlayTabId = null;
    }

    void (async (): Promise<OcrResultResponse> => {
      if (tabId === undefined || windowId === undefined) {
        return { ok: false, error: "タブ情報を取得できませんでした" };
      }

      const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
        format: "png",
      });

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
    })()
      .then(async (res) => {
        const job = activeJobs.get(jobId);
        const wasCancelled = Boolean(res.cancelled || job?.cancelled);
        activeJobs.delete(jobId);
        syncRunningJobs();

        const text = (res.text ?? "").trim();
        const hasText = !wasCancelled && res.ok && text.length > 0;
        if (hasText) {
          await appendHistory(text, res.thumb ?? "");
        }

        sendResponse(wasCancelled ? { ok: false, cancelled: true } : res);
      })
      .catch((err: unknown) => {
        activeJobs.delete(jobId);
        syncRunningJobs();
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return true;
  }

  return false;
});
