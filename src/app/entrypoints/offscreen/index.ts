import { createId, isOwnExtensionSender, runCmdPrograms, startProgram } from "../../../shared/api";
import { matchKind } from "../../../shared/model";
import { acceptCall } from "../../api/calls";
import { offscreenHandlers, type OffscreenEnv } from "../../api/offscreen/interpreter";
import {
  parseBackgroundToOffscreenMsg,
  receivedBackgroundToOffscreenMsg,
  type OffscreenToBackgroundMsg,
} from "../../../entities/messaging";
import { offscreenCmdProgram } from "../../model/offscreen/program";
import { INITIAL_OFFSCREEN_MODEL } from "../../model/offscreen/state";
import { updateOffscreen } from "../../model/offscreen/update";

const idSource = {
  crypto: { randomUUID: () => crypto.randomUUID() },
  Date: { now: () => Date.now() },
  Math: { random: () => Math.random() },
};

const offscreenEnv: OffscreenEnv = {
  chrome: {
    runtime: {
      get id() {
        return chrome.runtime.id;
      },
      sendMessage: (message) =>
        chrome.runtime.sendMessage<OffscreenToBackgroundMsg, unknown>(message),
    },
  },
  reportProgress: (status, progress) =>
    offscreenProgram.dispatch({ kind: "ProgressEmitted", status, progress, now: Date.now() }),
  cancelledJobs: new Set(),
  croppedImages: new Map(),
  pendingCalls: new Map(),
};

const offscreenProgram = startProgram({
  init: [INITIAL_OFFSCREEN_MODEL, []],
  update: updateOffscreen,
  run: runCmdPrograms(offscreenCmdProgram, offscreenHandlers, offscreenEnv),
});

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender)) {
    return false;
  }
  return matchKind(parseBackgroundToOffscreenMsg(raw), {
    just: ({ value }) => {
      const msg = receivedBackgroundToOffscreenMsg(value, createId(idSource));
      return acceptCall(offscreenEnv, msg.callNo, sendResponse, () => {
        offscreenProgram.dispatch({ kind: "Background", msg });
      });
    },
    nothing: () => false,
  });
});
