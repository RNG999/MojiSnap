import { jobCallNo } from "../../../entities/messaging";
import {
  Effect,
  fromMaybe,
  just,
  nothing,
  createWire,
  maybe,
  performedWith,
  pure,
  type Maybe,
} from "../../../shared/model";
import type { BackgroundCmd, BackgroundCmdSignature } from "./cmd";
import type { BackgroundMsg } from "./msg";
import {
  backgroundPerform,
  type BackgroundEffect,
  type BackgroundSignature,
  type TabTarget,
} from "./signature";

const NO_OCR_RESPONSE = "OCR処理から応答がありません";

type CmdProgram = BackgroundEffect<Maybe<BackgroundMsg>>;

function captureFlow({
  jobId,
  tabId,
  windowId,
  rect,
  scale,
  writingMode,
}: Extract<BackgroundCmd, { readonly kind: "RunCaptureFlow" }>): CmdProgram {
  const failed = (error: string): Maybe<BackgroundMsg> =>
    just({ kind: "CaptureFailed", jobId, error });
  return Effect.gen(function* () {
    const shot = yield* backgroundPerform({ kind: "CaptureVisibleTab", windowId });
    if (!shot.ok) {
      return failed(shot.error);
    }
    yield* backgroundPerform({ kind: "ocr:screenshotTaken", tabId, jobId });
    const offscreen = yield* backgroundPerform({ kind: "EnsureOffscreen" });
    if (!offscreen.ok) {
      return failed(offscreen.error);
    }
    const asked = yield* backgroundPerform({
      kind: "ocr:run",
      target: "offscreen",
      jobId,
      dataUrl: shot.value,
      rect,
      scale,
      writingMode,
      tabId,
    });
    if (!asked.ok) {
      return failed(asked.error.message);
    }
    return just({
      kind: "CaptureCompleted",
      jobId,
      response: fromMaybe(asked.value, { kind: "error", error: NO_OCR_RESPONSE }),
    });
  });
}

function replyCapture({
  jobId,
  response,
  clip,
}: Extract<BackgroundCmd, { readonly kind: "ReplyCapture" }>): CmdProgram {
  return Effect.gen(function* () {
    if (clip.kind === "just") {
      yield* backgroundPerform({ kind: "AppendClip", ...clip.value });
    }
    yield* backgroundPerform({ kind: "Reply", callNo: jobCallNo(jobId), response });
    return nothing();
  });
}

function isInjectableUrl(url: string): boolean {
  return /^(https?|file):/iu.test(url);
}

/** The given tab, or else the active one, once the content script is in it. */
function injectedTab(tab: Maybe<TabTarget>): BackgroundEffect<Maybe<number>> {
  return Effect.gen(function* () {
    const target = tab.kind === "just" ? tab : yield* backgroundPerform({ kind: "ReadActiveTab" });
    if (target.kind === "nothing") {
      return nothing();
    }
    const { id, url } = target.value;
    if (url.kind === "just" && !isInjectableUrl(url.value)) {
      return nothing();
    }
    const injected = yield* backgroundPerform({ kind: "InjectContentScript", tabId: id });
    return injected ? just(id) : nothing();
  });
}

function toggleOverlay({
  tab,
  overlayTabId,
}: Extract<BackgroundCmd, { readonly kind: "ToggleOverlay" }>): CmdProgram {
  return Effect.gen(function* () {
    const target = yield* injectedTab(tab);
    if (target.kind === "nothing") {
      return nothing();
    }
    const tabId = target.value;
    if (overlayTabId.kind === "just" && overlayTabId.value !== tabId) {
      yield* backgroundPerform({ kind: "overlay:close", tabId: overlayTabId.value });
    }
    const toggled = yield* backgroundPerform({ kind: "overlay:toggle", tabId });
    const open = toggled.ok && maybe(toggled.value, false, (response) => response.open);
    return just({ kind: "OverlayToggled", tabId, open });
  });
}

function toggleClipPanel({
  tab,
}: Extract<BackgroundCmd, { readonly kind: "ToggleClipPanel" }>): CmdProgram {
  return Effect.gen(function* () {
    const target = yield* injectedTab(tab);
    if (target.kind === "just") {
      yield* backgroundPerform({ kind: "clips:toggle", tabId: target.value });
    }
    return nothing();
  });
}

function warmOcrEngine(): CmdProgram {
  return Effect.gen(function* () {
    const offscreen = yield* backgroundPerform({ kind: "EnsureOffscreen" });
    if (offscreen.ok) {
      yield* backgroundPerform({ kind: "ocr:warm", target: "offscreen" });
    }
    return nothing();
  });
}

function writeClipboard({
  callNo,
  text,
}: Extract<BackgroundCmd, { readonly kind: "WriteClipboard" }>): CmdProgram {
  return Effect.gen(function* () {
    const offscreen = yield* backgroundPerform({ kind: "EnsureOffscreen" });
    const written = offscreen.ok
      ? yield* backgroundPerform({ kind: "clipboard:write", target: "offscreen", text })
      : offscreen;
    const ok = written.ok && maybe(written.value, false, (response) => response.ok);
    yield* backgroundPerform({ kind: "Reply", callNo, response: { ok } });
    return nothing();
  });
}

const performed = performedWith<BackgroundSignature, Maybe<BackgroundMsg>>(nothing());

export const backgroundCmdProgram: (cmd: BackgroundCmd) => CmdProgram = createWire<
  BackgroundCmdSignature,
  BackgroundSignature
>({
  RunCaptureFlow: captureFlow,
  ReplyCapture: replyCapture,
  ToggleOverlay: toggleOverlay,
  ToggleClipPanel: toggleClipPanel,
  WarmOcrEngine: warmOcrEngine,
  WriteClipboard: writeClipboard,
  "ocr:cancel": performed,
  ClearClips: performed,
  DeleteClip: performed,
  EditClip: performed,
  RevertClipToExtracted: performed,
  "ocr:progress": performed,
  SaveRunningJobs: performed,
  Reply: performed,
});

const ended = (): CmdProgram => pure(nothing());

/** What is run in place of a command's program when a handler stopped it: the job or the call it held is still ended. */
export const backgroundKilledProgram = (signal: string): ((cmd: BackgroundCmd) => CmdProgram) =>
  createWire<BackgroundCmdSignature, BackgroundSignature>({
    RunCaptureFlow: ({ jobId }) => pure(just({ kind: "CaptureFailed", jobId, error: signal })),
    ReplyCapture: ({ jobId, response }) =>
      performed({ kind: "Reply", callNo: jobCallNo(jobId), response }),
    WriteClipboard: ({ callNo }) => performed({ kind: "Reply", callNo, response: { ok: false } }),
    ToggleOverlay: ended,
    ToggleClipPanel: ended,
    WarmOcrEngine: ended,
    "ocr:cancel": ended,
    ClearClips: ended,
    DeleteClip: ended,
    EditClip: ended,
    RevertClipToExtracted: ended,
    "ocr:progress": ended,
    SaveRunningJobs: ended,
    Reply: ended,
  });
