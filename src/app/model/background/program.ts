import { jobCallNo } from "../../../entities/messaging";
import {
  Effect,
  fromMaybe,
  just,
  nothing,
  createWire,
  performedWith,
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
  dir,
}: Extract<BackgroundCmd, { readonly kind: "RunCaptureFlow" }>): CmdProgram {
  const failed = (error: string): Maybe<BackgroundMsg> =>
    just({ kind: "CaptureFailed", jobId, error });
  return Effect.gen(function* () {
    const shot = yield* backgroundPerform({ kind: "CaptureVisibleTab", windowId });
    if (!shot.ok) {
      return failed(shot.error);
    }
    yield* backgroundPerform({
      kind: "NotifyTab",
      tabId,
      message: { kind: "ocr:captured", jobId },
    });
    const offscreen = yield* backgroundPerform({ kind: "EnsureOffscreen" });
    if (!offscreen.ok) {
      return failed(offscreen.error);
    }
    const ran = yield* backgroundPerform({
      kind: "RunOcrOffscreen",
      request: {
        target: "offscreen",
        kind: "ocr:run",
        jobId,
        dataUrl: shot.value,
        rect,
        scale,
        dir,
        tabId,
      },
    });
    if (!ran.ok) {
      return failed(ran.error);
    }
    return just({
      kind: "CaptureCompleted",
      jobId,
      response: fromMaybe({ kind: "error", error: NO_OCR_RESPONSE }, ran.value),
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

function toggleOcrOverlay({
  tab,
  previous,
}: Extract<BackgroundCmd, { readonly kind: "ToggleOcrOverlay" }>): CmdProgram {
  return Effect.gen(function* () {
    const target = yield* injectedTab(tab);
    if (target.kind === "nothing") {
      return nothing();
    }
    const tabId = target.value;
    if (previous.kind === "just" && previous.value !== tabId) {
      yield* backgroundPerform({
        kind: "NotifyTab",
        tabId: previous.value,
        message: { kind: "ocr:close" },
      });
    }
    const open = yield* backgroundPerform({ kind: "ToggleOverlay", tabId });
    return just({ kind: "OverlayToggled", tabId, open });
  });
}

function toggleClipboardPanel({
  tab,
}: Extract<BackgroundCmd, { readonly kind: "ToggleClipboardPanel" }>): CmdProgram {
  return Effect.gen(function* () {
    const target = yield* injectedTab(tab);
    if (target.kind === "just") {
      yield* backgroundPerform({
        kind: "NotifyTab",
        tabId: target.value,
        message: { kind: "clipboard:toggle" },
      });
    }
    return nothing();
  });
}

function warmOcr(): CmdProgram {
  return Effect.gen(function* () {
    const offscreen = yield* backgroundPerform({ kind: "EnsureOffscreen" });
    if (offscreen.ok) {
      yield* backgroundPerform({ kind: "WarmOcrOffscreen" });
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
    const ok = offscreen.ok
      ? yield* backgroundPerform({ kind: "WriteClipboardOffscreen", text })
      : false;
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
  ToggleOcrOverlay: toggleOcrOverlay,
  ToggleClipboardPanel: toggleClipboardPanel,
  WarmOcr: warmOcr,
  WriteClipboard: writeClipboard,
  CancelOcrOffscreen: performed,
  ClearClips: performed,
  DeleteClip: performed,
  NotifyTab: performed,
  SaveRunningJobs: performed,
  Reply: performed,
});
