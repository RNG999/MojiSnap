import { createId, isOwnExtensionSender, runCmdPrograms, startProgram } from "../../../shared/api";
import { matchKind, matchKindTo } from "../../../shared/model";
import {
  offscreenHandlers,
  registerCopyReply,
  registerRunReply,
  type OffscreenEnv,
} from "../../api/offscreen/interpreter";
import {
  parseBackgroundToOffscreenMsg,
  type BackgroundToOffscreenMsg,
  type BackgroundToOffscreenResponses,
  type Replying,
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
  pendingRunReplies: new Map(),
  pendingCopyReplies: new Map(),
};

const offscreenProgram = startProgram({
  init: [INITIAL_OFFSCREEN_MODEL, []],
  update: updateOffscreen,
  run: runCmdPrograms(offscreenCmdProgram, offscreenHandlers, offscreenEnv),
});

function handleMessage(
  msg: BackgroundToOffscreenMsg,
  sendResponse: (response: unknown) => void,
): boolean {
  const requestId = createId(idSource);
  const tell = (): void => {
    offscreenProgram.dispatch({ kind: "Background", msg, requestId });
  };
  const tellAndConfirm = (reply: (response: { readonly ok: boolean }) => void): boolean => {
    tell();
    reply({ ok: true });
    return false;
  };
  return matchKindTo<BackgroundToOffscreenMsg, Replying<BackgroundToOffscreenResponses, boolean>>(
    msg,
    {
      "ocr:cancel": () => (reply) => tellAndConfirm(reply),
      "ocr:warm": () => (reply) => tellAndConfirm(reply),
      "clipboard:write": () => (reply) => {
        registerCopyReply(offscreenEnv, requestId, reply);
        tell();
        return true;
      },
      "ocr:run":
        ({ jobId }) =>
        (reply) => {
          registerRunReply(offscreenEnv, jobId, reply);
          tell();
          return true;
        },
    },
  )(sendResponse);
}

chrome.runtime.onMessage.addListener((raw: unknown, sender, sendResponse) => {
  if (!isOwnExtensionSender(sender)) {
    return false;
  }
  return matchKind(parseBackgroundToOffscreenMsg(raw), {
    just: ({ value }) => handleMessage(value, sendResponse),
    nothing: () => false,
  });
});
