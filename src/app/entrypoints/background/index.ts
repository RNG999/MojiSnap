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
  matchKindWithReply,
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
  type ContentToBgResponses,
  type OffscreenToBgMsg,
  type OffscreenToBgResponses,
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
  sendResponse: (response: ContentToBgResponses["ocr:capture"]) => void,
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
  sendResponse: (response: OffscreenToBgResponses["ocr:progress"]) => void,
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
  sendResponse: (response: ContentToBgResponses["ocr:cancel"]) => void,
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
  return matchKindWithReply<ContentToBgMsg, ContentToBgResponses, boolean>(msg, sendResponse, {
    "ocr:warm": (_warm, reply) => {
      void ensureOffscreenDocument()
        .then(() => sendToOffscreen({ target: "offscreen", kind: "ocr:warm" }))
        .catch(() => {});
      reply({ ok: true });
      return false;
    },
    "clipboard:write": ({ text }, reply) => {
      void ensureOffscreenDocument()
        .then(() => sendToOffscreen({ target: "offscreen", kind: "clipboard:write", text }))
        .then((res) => reply(fromMaybe({ ok: false }, res)))
        .catch(() => reply({ ok: false }));
      return true;
    },
    "clips:delete": ({ id }, reply) => {
      void deleteClip(id);
      reply({ ok: true });
      return false;
    },
    "clips:clear": (_clear, reply) => {
      void clearClips();
      reply({ ok: true });
      return false;
    },
    "ocr:cancel": (cancel, reply) => handleCancelMessage(cancel, sender, reply),
    "ocr:capture": (capture, reply) => handleCaptureMessage(capture, sender, reply),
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
