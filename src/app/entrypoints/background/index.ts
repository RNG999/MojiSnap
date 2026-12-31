import {
  createId,
  isOffscreenSender,
  isOwnExtensionSender,
  runCmdPrograms,
  startProgram,
} from "../../../shared/api";
import {
  fromUndefined,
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
  parseContentToBackgroundMsg,
  parseOffscreenToBackgroundMsg,
  type BackgroundToContentMsg,
  type BackgroundToOffscreenMsg,
  type ContentToBackgroundMsg,
  type ContentToBackgroundResponses,
  type OffscreenToBackgroundMsg,
  type OffscreenToBackgroundResponses,
} from "../../../entities/messaging";

const backgroundEnv: BackgroundEnv = {
  chrome: {
    runtime: {
      get id() {
        return chrome.runtime.id;
      },
      sendMessage: (message) =>
        chrome.runtime.sendMessage<BackgroundToOffscreenMsg, unknown>(message),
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
        chrome.tabs.sendMessage<BackgroundToContentMsg, unknown>(tabId, message),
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
const backgroundProgram = startProgram({
  init: [INITIAL_BACKGROUND_MODEL, []],
  update: updateBackground,
  run: runCmdPrograms(backgroundCmdProgram, backgroundHandlers, backgroundEnv),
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
  backgroundProgram.dispatch({ kind: "OcrToggleRequested", tab: toTabTarget(just(tab)) });
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "start_ocr") {
    backgroundProgram.dispatch({
      kind: "OcrToggleRequested",
      tab: toTabTarget(fromUndefined(tab)),
    });
  } else if (command === "open_clipboard") {
    backgroundProgram.dispatch({
      kind: "ClipboardToggleRequested",
      tab: toTabTarget(fromUndefined(tab)),
    });
  }
});

function handleProgressMessage(
  msg: OffscreenToBackgroundMsg,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: OffscreenToBackgroundResponses["ocr:progress"]) => void,
): boolean {
  if (!isOffscreenSender(sender)) {
    return false;
  }
  backgroundProgram.dispatch({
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

function activeJobCount(): number {
  return Object.values(backgroundProgram.getState().jobs).filter((j) => !j.cancelled).length;
}

function handleContentMessage(
  msg: ContentToBackgroundMsg,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
): boolean {
  const requestId = createId(backgroundEnv);
  const tell = (): void => {
    backgroundProgram.dispatch({
      kind: "Content",
      msg,
      from: { tabId: fromUndefined(sender.tab?.id), windowId: fromUndefined(sender.tab?.windowId) },
      requestId,
    });
  };
  const tellAndConfirm = (reply: (response: { readonly ok: boolean }) => void): boolean => {
    tell();
    reply({ ok: true });
    return false;
  };
  return matchKindWithReply<ContentToBackgroundMsg, ContentToBackgroundResponses, boolean>(
    msg,
    sendResponse,
    {
      "ocr:warm": (_warm, reply) => tellAndConfirm(reply),
      "clips:delete": (_delete, reply) => tellAndConfirm(reply),
      "clips:clear": (_clear, reply) => tellAndConfirm(reply),
      "clipboard:write": (_write, reply) => {
        registerCopyReply(backgroundEnv, requestId, reply);
        tell();
        return true;
      },
      "ocr:cancel": (_cancel, reply) => {
        const before = activeJobCount();
        tell();
        reply({ ok: true, cancelledCount: Math.max(0, before - activeJobCount()) });
        return false;
      },
      "ocr:capture": ({ jobId }, reply) => {
        registerCaptureReply(backgroundEnv, jobId, reply);
        tell();
        return true;
      },
    },
  );
}

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender)) {
    return false;
  }
  return matchKind(parseOffscreenToBackgroundMsg(raw), {
    just: ({ value }) => handleProgressMessage(value, sender, sendResponse),
    nothing: () =>
      matchKind(parseContentToBackgroundMsg(raw), {
        just: ({ value }) => handleContentMessage(value, sender, sendResponse),
        nothing: () => false,
      }),
  });
});
