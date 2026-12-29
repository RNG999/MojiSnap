import type { OcrResultResponse } from "../../../entities/ocr";
import { isOffscreenSender, isOwnExtensionSender } from "../../../shared/api";
import { createId } from "../../../shared/lib/id";
import { asJobId, fromUndefined, isValidRect, type JobId } from "../../../shared/model";
import { clearClips, deleteClip } from "../../api/background/clip";
import { createBackgroundInterpreter } from "../../api/background/interpreter";
import { ensureOffscreenDocument } from "../../api/background/offscreen";
import { initBackgroundSessionAccess } from "../../api/background/session";
import { toggleClipboardOnTab, triggerOcrOnTab } from "../../api/background/tab";
import { sendToOffscreen } from "../../api/channels";
import type { BackgroundCmd } from "../../model/background/cmd";
import type { BackgroundMsg } from "../../model/background/msg";
import { INITIAL_BACKGROUND_MODEL, type BackgroundModel } from "../../model/background/state";
import { updateBackground } from "../../model/background/update";
import type { BackgroundInboundMsg, ContentToBgMsg, OffscreenToBgMsg } from "../../model/messages";

let bgModel: BackgroundModel = INITIAL_BACKGROUND_MODEL;
const bgInterpreter = createBackgroundInterpreter();

initBackgroundSessionAccess();

function dispatchBackground(msg: BackgroundMsg): readonly BackgroundCmd[] {
  const [nextModel, cmds] = updateBackground(bgModel, msg);
  bgModel = nextModel;
  for (const cmd of cmds) {
    bgInterpreter.execute(cmd, dispatchBackground);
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
    let targetTab = fromUndefined(tab);
    if (targetTab.kind === "nothing" || !targetTab.value.id) {
      const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
      targetTab = fromUndefined(active);
    }
    if (targetTab.kind === "nothing") {
      return;
    }
    if (command === "start_ocr") {
      await triggerOcrOnTab(targetTab.value);
    } else {
      await toggleClipboardOnTab(targetTab.value);
    }
  })();
});

function handleCaptureMessage(
  msg: Extract<ContentToBgMsg, { readonly type: "ocr:capture" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: OcrResultResponse) => void,
): boolean {
  if (!isValidRect(msg.rect)) {
    sendResponse({ kind: "error", error: "選択範囲が不正です" } satisfies OcrResultResponse);
    return false;
  }
  const jobId: JobId = asJobId(msg.jobId || createId());
  bgInterpreter.registerReply(jobId, sendResponse);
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
  msg: OffscreenToBgMsg,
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
  msg: Extract<ContentToBgMsg, { readonly type: "ocr:cancel" }>,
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

function handleContentMessage(
  msg: ContentToBgMsg,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
): boolean {
  if (msg.type === "ocr:warm") {
    void ensureOffscreenDocument()
      .then(() => sendToOffscreen({ target: "offscreen", type: "ocr:warm" }))
      .catch(() => {});
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "clipboard:write") {
    void ensureOffscreenDocument()
      .then(() => sendToOffscreen({ target: "offscreen", type: "clipboard:write", text: msg.text }))
      .then((res) => sendResponse(res ?? { ok: false }))
      .catch((err: unknown) =>
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
      );
    return true;
  }
  if (msg.type === "clips:delete") {
    void deleteClip(msg.id);
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "clips:clear") {
    void clearClips();
    sendResponse({ ok: true });
    return false;
  }
  if (msg.type === "ocr:cancel") {
    return handleCancelMessage(msg, sender, sendResponse);
  }
  if (msg.type === "ocr:capture") {
    return handleCaptureMessage(msg, sender, sendResponse);
  }
  return false;
}

chrome.runtime.onMessage.addListener((msg: BackgroundInboundMsg, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender) || !msg || typeof msg !== "object") {
    return false;
  }
  if ("target" in msg) {
    return msg.target === "background" ? handleProgressMessage(msg, sender, sendResponse) : false;
  }
  return handleContentMessage(msg, sender, sendResponse);
});
