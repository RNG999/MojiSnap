import type { OcrResultResponse } from "../../../entities/ocr";
import {
  createId,
  isOffscreenSender,
  isOwnExtensionSender,
  startProgram,
} from "../../../shared/api";
import {
  asJobId,
  fromMaybe,
  fromUndefined,
  isValidRect,
  just,
  nothing,
  matchKind,
  type JobId,
} from "../../../shared/model";
import { clearClips, deleteClip } from "../../api/background/clip";
import { createBackgroundInterpreter } from "../../api/background/interpreter";
import { ensureOffscreenDocument } from "../../api/background/offscreen";
import { initBackgroundSessionAccess } from "../../api/background/session";
import { toggleClipboardOnTab, triggerOcrOnTab } from "../../api/background/tab";
import { sendToOffscreen } from "../../api/channels";
import { INITIAL_BACKGROUND_MODEL } from "../../model/background/state";
import { updateBackground } from "../../model/background/update";
import {
  parseContentToBgMsg,
  parseOffscreenToBgMsg,
  type ContentToBgMsg,
  type OffscreenToBgMsg,
} from "../../model/messages";

const bgExecutor = createBackgroundInterpreter();
const bgProgram = startProgram({
  init: [INITIAL_BACKGROUND_MODEL, []],
  update: updateBackground,
  interpreter: bgExecutor.interpreter,
});

initBackgroundSessionAccess();

chrome.action.onClicked.addListener((tab) => {
  void triggerOcrOnTab(tab);
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== "start_ocr" && command !== "open_clipboard") {
    return;
  }
  void (async (): Promise<void> => {
    const targetTab = tab?.id
      ? just(tab)
      : fromUndefined((await chrome.tabs.query({ active: true, currentWindow: true }))[0]);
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
  msg: Extract<ContentToBgMsg, { readonly kind: "ocr:capture" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: OcrResultResponse) => void,
): boolean {
  if (!isValidRect(msg.rect)) {
    sendResponse({ kind: "error", error: "選択範囲が不正です" } satisfies OcrResultResponse);
    return false;
  }
  const jobId: JobId = asJobId(msg.jobId || createId());
  bgExecutor.registerReply(jobId, sendResponse);
  bgProgram.dispatch({
    kind: "CaptureRequested",
    jobId,
    tabId: fromUndefined(sender.tab?.id),
    windowId: fromUndefined(sender.tab?.windowId),
    rect: msg.rect,
    scale: msg.scale,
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
  bgProgram.dispatch({
    kind: "ProgressReported",
    jobId: asJobId(msg.jobId),
    tabId: just(msg.tabId),
    status: msg.status,
    progress: msg.progress,
    thumb: msg.thumb,
  });
  sendResponse({ ok: true });
  return false;
}

function handleCancelMessage(
  msg: Extract<ContentToBgMsg, { readonly kind: "ocr:cancel" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: { readonly ok: boolean; readonly cancelledCount: number }) => void,
): boolean {
  const beforeActive = Object.values(bgProgram.getState().jobs).filter((j) => !j.cancelled).length;
  bgProgram.dispatch({
    kind: "CancelRequested",
    jobId: msg.jobId ? just(asJobId(msg.jobId)) : nothing(),
    senderTabId: fromUndefined(sender.tab?.id),
  });
  const afterActive = Object.values(bgProgram.getState().jobs).filter((j) => !j.cancelled).length;
  sendResponse({ ok: true, cancelledCount: Math.max(0, beforeActive - afterActive) });
  return false;
}

function handleContentMessage(
  msg: ContentToBgMsg,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
): boolean {
  return matchKind(msg, {
    "ocr:warm": () => {
      void ensureOffscreenDocument()
        .then(() => sendToOffscreen({ target: "offscreen", kind: "ocr:warm" }))
        .catch(() => {});
      sendResponse({ ok: true });
      return false;
    },
    "clipboard:write": ({ text }) => {
      void ensureOffscreenDocument()
        .then(() => sendToOffscreen({ target: "offscreen", kind: "clipboard:write", text }))
        .then((res) => sendResponse(fromMaybe({ ok: false }, res)))
        .catch(() => sendResponse({ ok: false }));
      return true;
    },
    "clips:delete": ({ id }) => {
      void deleteClip(id);
      sendResponse({ ok: true });
      return false;
    },
    "clips:clear": () => {
      void clearClips();
      sendResponse({ ok: true });
      return false;
    },
    "ocr:cancel": (cancel) => handleCancelMessage(cancel, sender, sendResponse),
    "ocr:capture": (capture) => handleCaptureMessage(capture, sender, sendResponse),
  });
}

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender)) {
    return false;
  }
  return matchKind(parseOffscreenToBgMsg(raw), {
    just: ({ value }) => handleProgressMessage(value, sender, sendResponse),
    nothing: () =>
      matchKind(parseContentToBgMsg(raw), {
        just: ({ value }) => handleContentMessage(value, sender, sendResponse),
        nothing: () => false,
      }),
  });
});
