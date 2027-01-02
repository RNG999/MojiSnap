import { createId, isOwnSender, runCmdPrograms, startProgram } from "../../../shared/api";
import { matchKind } from "../../../shared/model";
import { acceptCall } from "../../api/calls";
import {
  createOcrHost,
  offscreenHandlers,
  type OffscreenEnv,
} from "../../api/offscreen/interpreter";
import {
  parseRequest,
  backgroundToOffscreen,
  receivedMsg,
  type OffscreenToBackgroundRequest,
} from "../../../entities/messaging";
import { offscreenCmdProgram, offscreenKilledProgram } from "../../model/offscreen/program";
import { INITIAL_OFFSCREEN_MODEL } from "../../model/offscreen/state";
import { updateOffscreen } from "../../model/offscreen/update";

const idSource = {
  crypto: { randomUUID: () => crypto.randomUUID() },
  Date: { now: () => Date.now() },
  Math: { random: () => Math.random() },
};

declare const ort: OffscreenEnv["ocrHost"]["ort"];

const offscreenDocument = {
  createElement: <Tag extends "canvas" | "img" | "textarea">(tag: Tag) =>
    document.createElement(tag),
  body: { append: (node: Node) => document.body.append(node) },
  execCommand: () => document.execCommand("copy"),
};

const offscreenEnv: OffscreenEnv = {
  chrome: {
    runtime: {
      get id() {
        return chrome.runtime.id;
      },
      sendMessage: (message) =>
        chrome.runtime.sendMessage<OffscreenToBackgroundRequest, unknown>(message),
    },
  },
  reportProgress: (status, progress) =>
    offscreenProgram.dispatch({ kind: "ProgressEmitted", status, progress, now: Date.now() }),
  ocrHost: createOcrHost({
    fetchWithoutCredentials: (url, timeoutMs) =>
      fetch(url, { mode: "cors", credentials: "omit", signal: AbortSignal.timeout(timeoutMs) }),
    crypto: { subtle: { digest: (algorithm, data) => crypto.subtle.digest(algorithm, data) } },
    navigator: { storage: { getDirectory: () => navigator.storage.getDirectory() } },
    Date: { now: () => Date.now() },
    setTimeout: (handler, ms) => setTimeout(handler, ms),
    document: offscreenDocument,
    ort,
    wasm: {
      paths: chrome.runtime.getURL("vendor/ort/"),
      canShareMemory: globalThis.crossOriginIsolated && typeof SharedArrayBuffer === "function",
      hardwareConcurrency: navigator.hardwareConcurrency,
    },
  }),
  document: offscreenDocument,
  cancelledJobs: new Set(),
  croppedImages: new Map(),
  pendingCalls: new Map(),
};

const offscreenProgram = startProgram({
  init: [INITIAL_OFFSCREEN_MODEL, []],
  update: updateOffscreen,
  run: runCmdPrograms(offscreenCmdProgram, offscreenKilledProgram, offscreenHandlers, offscreenEnv),
});

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnSender(sender, offscreenEnv.chrome.runtime)) {
    return false;
  }
  return matchKind(parseRequest(backgroundToOffscreen, raw), {
    just: ({ value }) => {
      const msg = receivedMsg(backgroundToOffscreen, value, createId(idSource), sender);
      return acceptCall(offscreenEnv, msg.callNo, sendResponse, () => {
        offscreenProgram.dispatch({ kind: "Background", msg });
      });
    },
    nothing: () => false,
  });
});
