import {
  createId,
  isOffscreenSender,
  isOwnSender,
  runCmdPrograms,
  startProgram,
} from "../../../shared/api";
import { toMaybe, just, Maybe, matchKind, nothing } from "../../../shared/model";
import { acceptCall } from "../../api/calls";
import { backgroundHandlers, type BackgroundEnv } from "../../api/background/interpreter";
import type { TabTarget } from "../../model/background/signature";
import { backgroundCmdProgram, backgroundKilledProgram } from "../../model/background/program";
import { INITIAL_BACKGROUND_MODEL } from "../../model/background/state";
import { updateBackground } from "../../model/background/update";
import {
  parseRequest,
  contentToBackground,
  offscreenToBackground,
  receivedMsg,
  type BackgroundToContentRequest,
  type BackgroundToOffscreenRequest,
} from "../../../entities/messaging";

const backgroundEnv: BackgroundEnv = {
  chrome: {
    runtime: {
      get id() {
        return chrome.runtime.id;
      },
      sendMessage: (message) =>
        chrome.runtime.sendMessage<BackgroundToOffscreenRequest, unknown>(message),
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
        chrome.tabs.sendMessage<BackgroundToContentRequest, unknown>(tabId, message),
    },
    scripting: { executeScript: (injection) => chrome.scripting.executeScript(injection) },
    offscreen: { createDocument: (parameters) => chrome.offscreen.createDocument(parameters) },
  },
  crypto: { randomUUID: () => crypto.randomUUID() },
  Date: { now: () => Date.now() },
  Math: { random: () => Math.random() },
  state: { clipWrites: Promise.resolve(), creatingOffscreen: nothing() },
  pendingCalls: new Map(),
};
const backgroundProgram = startProgram({
  init: [INITIAL_BACKGROUND_MODEL, []],
  update: updateBackground,
  run: runCmdPrograms(
    backgroundCmdProgram,
    backgroundKilledProgram,
    backgroundHandlers,
    backgroundEnv,
  ),
});

void chrome.storage.session
  .setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" })
  .catch(() => {});

function toTabTarget(tab: Maybe<chrome.tabs.Tab>): Maybe<TabTarget> {
  return Maybe.gen(function* () {
    const { id, url } = yield* Maybe.unwrap(tab);
    return { id: yield* Maybe.unwrap(toMaybe(id)), url: toMaybe(url) };
  });
}

chrome.action.onClicked.addListener((tab) => {
  backgroundProgram.dispatch({ kind: "OverlayToggleRequested", tab: toTabTarget(just(tab)) });
});

chrome.commands.onCommand.addListener((command, tab) => {
  if (command === "start_ocr") {
    backgroundProgram.dispatch({
      kind: "OverlayToggleRequested",
      tab: toTabTarget(toMaybe(tab)),
    });
  } else if (command === "open_clipboard") {
    backgroundProgram.dispatch({
      kind: "ClipPanelToggleRequested",
      tab: toTabTarget(toMaybe(tab)),
    });
  }
});

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnSender(sender, backgroundEnv.chrome.runtime)) {
    return false;
  }
  const fresh = createId(backgroundEnv);
  return matchKind(parseRequest(offscreenToBackground, raw), {
    just: ({ value }) => {
      if (!isOffscreenSender(sender, backgroundEnv.chrome.runtime)) {
        return false;
      }
      const msg = receivedMsg(offscreenToBackground, value, fresh, sender);
      return acceptCall(backgroundEnv, msg.callNo, sendResponse, () => {
        backgroundProgram.dispatch({ kind: "Offscreen", msg });
      });
    },
    nothing: () =>
      matchKind(parseRequest(contentToBackground, raw), {
        just: ({ value }) => {
          const msg = receivedMsg(contentToBackground, value, fresh, sender);
          const from = {
            tabId: toMaybe(sender.tab?.id),
            windowId: toMaybe(sender.tab?.windowId),
          };
          return acceptCall(backgroundEnv, msg.callNo, sendResponse, () => {
            backgroundProgram.dispatch({ kind: "Content", msg, from });
          });
        },
        nothing: () => false,
      }),
  });
});
