import type { OcrResultResponse } from "../../../entities/ocr";
import { isOffscreenSender, isOwnExtensionSender } from "../../../shared/api";
import { createId } from "../../../shared/lib/id";
import { asJobId, fromUndefined, isValidRect, matchKind, type JobId } from "../../../shared/model";
import { appendClip } from "../../api/background/clip";
import { ensureOffscreenDocument } from "../../api/background/offscreen";
import { initBackgroundSessionAccess, saveRunningJobs } from "../../api/background/session";
import {
  clearActiveOverlayTab,
  toggleClipboardOnTab,
  triggerOcrOnTab,
} from "../../api/background/tab";
import type { BackgroundCmd } from "../../model/background/cmd";
import type { BackgroundMsg } from "../../model/background/msg";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "../../model/background/state";
import { updateBackground } from "../../model/background/update";
import type { RuntimeMessage } from "../../model/messages";

let bgModel: BackgroundModel = INITIAL_BACKGROUND_MODEL;
const pendingReplies = new Map<string, (response: OcrResultResponse) => void>();

initBackgroundSessionAccess();

async function runCaptureFlow(
  cmd: Extract<BackgroundCmd, { readonly kind: "RunCaptureFlow" }>,
): Promise<OcrResultResponse> {
  if (cmd.tabId.kind !== "just" || cmd.windowId.kind !== "just") {
    return { kind: "error", error: "タブ情報を取得できませんでした" };
  }
  const tabId = cmd.tabId.value;
  const dataUrl = await chrome.tabs.captureVisibleTab(cmd.windowId.value, { format: "png" });
  void chrome.tabs.sendMessage(tabId, { type: "ocr:captured", jobId: cmd.jobId }).catch(() => {});
  await ensureOffscreenDocument();
  return await chrome.runtime.sendMessage<RuntimeMessage, OcrResultResponse>({
    target: "offscreen",
    type: "ocr:run",
    jobId: cmd.jobId,
    dataUrl,
    rect: cmd.rect,
    dpr: cmd.dpr,
    dir: cmd.dir,
    tabId,
  });
}

function executeBackgroundCmd(cmd: BackgroundCmd): void {
  matchKind(cmd, {
    SyncRunningJobs: ({ jobs }) => {
      saveRunningJobs(jobs);
    },
    ClearOverlayTab: ({ tabId }) => {
      if (tabId.kind === "just") {
        clearActiveOverlayTab(tabId.value);
      }
    },
    RunCaptureFlow: (captureCmd) => {
      void runCaptureFlow(captureCmd)
        .then((response) => {
          dispatchBackground({ kind: "CaptureCompleted", jobId: captureCmd.jobId, response });
        })
        .catch((err: unknown) => {
          dispatchBackground({
            kind: "CaptureFailed",
            jobId: captureCmd.jobId,
            error: err instanceof Error ? err.message : String(err),
          });
        });
    },
    ForwardProgressToTab: ({ tabId, jobId, status, progress }) => {
      void chrome.tabs
        .sendMessage(tabId, { type: "ocr:progress", jobId, status, progress })
        .catch(() => {});
    },
    ForwardCancelToOffscreen: ({ jobId }) => {
      void chrome.runtime
        .sendMessage({ target: "offscreen", type: "ocr:cancel", jobId })
        .catch(() => {});
    },
    ReplyCapture: ({ jobId, response, clip }) => {
      const reply = pendingReplies.get(jobId);
      if (!reply) {
        return;
      }
      pendingReplies.delete(jobId);
      if (clip.kind === "just") {
        void appendClip(clip.value.text, clip.value.thumb)
          .catch(() => {})
          .finally(() => reply(response));
        return;
      }
      reply(response);
    },
  });
}

function dispatchBackground(msg: BackgroundMsg): readonly BackgroundCmd[] {
  const [nextModel, cmds] = updateBackground(bgModel, msg);
  bgModel = nextModel;
  for (const cmd of cmds) {
    executeBackgroundCmd(cmd);
  }
  return cmds;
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
  const jobId: JobId = asJobId(msg.jobId || createId());
  pendingReplies.set(jobId, sendResponse);
  dispatchBackground({
    kind: "CaptureRequested",
    jobId,
    tabId: fromUndefined(sender.tab?.id),
    windowId: fromUndefined(sender.tab?.windowId),
    rect: msg.rect,
    dpr: msg.dpr,
    dir: msg.dir,
  });
  return true;
}

function handleProgressMessage(
  msg: Extract<RuntimeMessage, { readonly type: "ocr:progress" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: { readonly ok: boolean }) => void,
): boolean {
  if (!isOffscreenSender(sender)) {
    return false;
  }
  dispatchBackground({
    kind: "ProgressReported",
    jobId: asJobId(msg.jobId),
    tabId: fromUndefined(msg.tabId),
    status: msg.status,
    progress: typeof msg.progress === "number" ? msg.progress : 0,
    thumb: msg.thumb ?? "",
  });
  sendResponse({ ok: true });
  return false;
}

function handleCancelMessage(
  msg: Extract<RuntimeMessage, { readonly type: "ocr:cancel" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: { readonly ok: boolean; readonly cancelledCount: number }) => void,
): boolean {
  const cmds = dispatchBackground({
    kind: "CancelRequested",
    jobId: fromUndefined(msg.jobId ? asJobId(msg.jobId) : undefined),
    senderTabId: fromUndefined(sender.tab?.id),
  });
  const cancelledCount = cmds.filter((c) => c.kind === "ForwardCancelToOffscreen").length;
  sendResponse({ ok: true, cancelledCount });
  return false;
}

chrome.runtime.onMessage.addListener((msg: RuntimeMessage, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender) || !msg || typeof msg !== "object") {
    return false;
  }
  if (msg.type === "ocr:progress" && msg.target === "background") {
    return handleProgressMessage(msg, sender, sendResponse);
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
    return handleCancelMessage(msg, sender, sendResponse);
  }
  if (msg.type === "ocr:capture") {
    return handleCaptureMessage(msg, sender, sendResponse);
  }
  return false;
});
