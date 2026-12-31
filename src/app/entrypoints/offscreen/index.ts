import type { OcrResultResponse } from "../../../entities/ocr";
import { createId, isOwnExtensionSender, runCmdPrograms, startProgram } from "../../../shared/api";
import { isNonEmptyRect, matchKind, matchKindWithReply } from "../../../shared/model";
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
  type OffscreenToBackgroundMsg,
} from "../../../entities/messaging";
import { offscreenCmdProgram } from "../../model/offscreen/program";
import { INITIAL_OFFSCREEN_MODEL } from "../../model/offscreen/state";
import { updateOffscreen } from "../../model/offscreen/update";

const MAX_DATA_URL_LENGTH = 40 * 1024 * 1024;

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

function handleRunMessage(
  {
    jobId,
    dataUrl,
    rect,
    scale,
    dir,
    tabId,
  }: Extract<BackgroundToOffscreenMsg, { readonly kind: "ocr:run" }>,
  sendResponse: (response: BackgroundToOffscreenResponses["ocr:run"]) => void,
): boolean {
  if (
    !dataUrl.startsWith("data:image/png;base64,") ||
    dataUrl.length > MAX_DATA_URL_LENGTH ||
    !isNonEmptyRect(rect)
  ) {
    sendResponse({
      kind: "error",
      error: "OCR 入力データが不正です",
    } satisfies OcrResultResponse);
    return false;
  }
  registerRunReply(offscreenEnv, jobId, sendResponse);
  offscreenProgram.dispatch({
    kind: "RunRequested",
    request: { jobId, dataUrl, rect, scale, dir, tabId },
  });
  return true;
}

function handleMessage(
  msg: BackgroundToOffscreenMsg,
  sendResponse: (response: unknown) => void,
): boolean {
  return matchKindWithReply<BackgroundToOffscreenMsg, BackgroundToOffscreenResponses, boolean>(
    msg,
    sendResponse,
    {
      "ocr:cancel": ({ jobId }, reply) => {
        offscreenProgram.dispatch({ kind: "CancelReceived", jobId });
        reply({ ok: true });
        return false;
      },
      "ocr:warm": (_warm, reply) => {
        offscreenProgram.dispatch({ kind: "WarmRequested" });
        reply({ ok: true });
        return false;
      },
      "clipboard:write": ({ text }, reply) => {
        const requestId = createId(idSource);
        registerCopyReply(offscreenEnv, requestId, reply);
        offscreenProgram.dispatch({ kind: "ClipboardWriteRequested", requestId, text });
        return true;
      },
      "ocr:run": (run, reply) => handleRunMessage(run, reply),
    },
  );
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
