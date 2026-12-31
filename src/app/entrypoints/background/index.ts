import type { OcrResultResponse } from "../../../entities/ocr";
import {
  createId,
  isOffscreenSender,
  isOwnExtensionSender,
  runCmdPrograms,
  startProgram,
} from "../../../shared/api";
import {
  fromUndefined,
  isNonEmptyRect,
  just,
  Maybe,
  matchKind,
  matchKindWithReply,
  nothing,
} from "../../../shared/model";
import {
  backgroundHandlers,
  registerCopyReply,
  registerCaptureReply,
  type BackgroundEnv,
} from "../../api/background/interpreter";
import type { TabTarget } from "../../model/background/ops";
import { backgroundCmdProgram } from "../../model/background/program";
import { INITIAL_BACKGROUND_MODEL } from "../../model/background/state";
import { updateBackground } from "../../model/background/update";
import {
  parseContentToBgMsg,
  parseOffscreenToBgMsg,
  type BgToContentMsg,
  type BgToOffscreenMsg,
  type ContentToBgMsg,
  type ContentToBgResponses,
  type OffscreenToBgMsg,
  type OffscreenToBgResponses,
} from "../../../entities/messaging";

const bgEnv: BackgroundEnv = {
  chrome: {
    runtime: {
      get id() {
        return chrome.runtime.id;
      },
      sendMessage: (message) => chrome.runtime.sendMessage<BgToOffscreenMsg, unknown>(message),
      getURL: (path) => chrome.runtime.getURL(path),
      getContexts: (filter) => chrome.runtime.getContexts(filter),
    },
    storage: {
      local: {
        get: (key) => chrome.storage.local.get(key),
        set: (items) => chrome.storage.local.set(items),
      },
      session: { set: (items) => chrome.storage.session.set(items) },
    },
    tabs: {
      captureVisibleTab: (windowId, options) => chrome.tabs.captureVisibleTab(windowId, options),
      query: (queryInfo) => chrome.tabs.query(queryInfo),
      sendMessage: (tabId, message) =>
        chrome.tabs.sendMessage<BgToContentMsg, unknown>(tabId, message),
    },
    scripting: { executeScript: (injection) => chrome.scripting.executeScript(injection) },
    offscreen: { createDocument: (parameters) => chrome.offscreen.createDocument(parameters) },
  },
  crypto: { randomUUID: () => crypto.randomUUID() },
  Date: { now: () => Date.now() },
  Math: { random: () => Math.random() },
  state: { clipWrites: Promise.resolve(), creatingOffscreen: nothing() },
  pendingCaptureReplies: new Map(),
  pendingCopyReplies: new Map(),
};
const bgProgram = startProgram({
  init: [INITIAL_BACKGROUND_MODEL, []],
  update: updateBackground,
  run: runCmdPrograms(backgroundCmdProgram, backgroundHandlers, bgEnv),
});

void chrome.storage.session
  .setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" })
  .catch(() => {});

function toTabTarget(tab: Maybe<chrome.tabs.Tab>): Maybe<TabTarget> {
  return Maybe.gen(function* () {
    const { id, url } = yield* Maybe.unwrap(tab);
    return { id: yield* Maybe.unwrap(fromUndefined(id)), url: fromUndefined(url) };
  });
}

chrome.action.onClicked.addListener((tab) => {
  bgProgram.dispatch({ kind: "OcrToggleRequested", tab: toTabTarget(just(tab)) });
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "start_ocr") {
    bgProgram.dispatch({ kind: "OcrToggleRequested", tab: toTabTarget(fromUndefined(tab)) });
  } else if (command === "open_clipboard") {
    bgProgram.dispatch({ kind: "ClipboardToggleRequested", tab: toTabTarget(fromUndefined(tab)) });
  }
});

function handleCaptureMessage(
  msg: Extract<ContentToBgMsg, { readonly kind: "ocr:capture" }>,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: ContentToBgResponses["ocr:capture"]) => void,
): boolean {
  if (!isNonEmptyRect(msg.rect)) {
    sendResponse({ kind: "error", error: "選択範囲が不正です" } satisfies OcrResultResponse);
    return false;
  }
  const { jobId } = msg;
  registerCaptureReply(bgEnv, jobId, sendResponse);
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
    jobId: msg.jobId,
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
  sendResponse: (response: ContentToBgResponses["ocr:cancel"]) => void,
): boolean {
  const beforeActive = Object.values(bgProgram.getState().jobs).filter((j) => !j.cancelled).length;
  bgProgram.dispatch({
    kind: "CancelRequested",
    jobId: msg.jobId,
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
      bgProgram.dispatch({ kind: "WarmRequested" });
      reply({ ok: true });
      return false;
    },
    "clipboard:write": ({ text }, reply) => {
      const requestId = createId(bgEnv);
      registerCopyReply(bgEnv, requestId, reply);
      bgProgram.dispatch({ kind: "ClipboardWriteRequested", requestId, text });
      return true;
    },
    "clips:delete": ({ id }, reply) => {
      bgProgram.dispatch({ kind: "ClipDeleteRequested", id });
      reply({ ok: true });
      return false;
    },
    "clips:clear": (_clear, reply) => {
      bgProgram.dispatch({ kind: "ClipsClearRequested" });
      reply({ ok: true });
      return false;
    },
    "ocr:cancel": (cancel, reply) => handleCancelMessage(cancel, reply),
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
