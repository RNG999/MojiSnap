import { jobCallNo } from "../../../entities/messaging";
import {
  Effect,
  fromMaybe,
  just,
  nothing,
  createWire,
  maybe,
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
    yield* backgroundPerform({ kind: "ocr:captured", tabId, jobId });
    const offscreen = yield* backgroundPerform({ kind: "EnsureOffscreen" });
    if (!offscreen.ok) {
      return failed(offscreen.error);
    }
    const ran = yield* backgroundPerform({
      kind: "ocr:run",
      target: "offscreen",
      jobId,
      dataUrl: shot.value,
      rect,
      scale,
      dir,
      tabId,
    });
    if (!ran.ok) {
      return failed(ran.error.message);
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
      yield* backgroundPerform({ kind: "ocr:close", tabId: previous.value });
    }
    const toggled = yield* backgroundPerform({ kind: "ocr:toggle", tabId });
    const open = toggled.ok && maybe(false, (response) => response.open, toggled.value);
    return just({ kind: "OverlayToggled", tabId, open });
  });
}

function toggleClipboardPanel({
  tab,
}: Extract<BackgroundCmd, { readonly kind: "ToggleClipboardPanel" }>): CmdProgram {
  return Effect.gen(function* () {
    const target = yield* injectedTab(tab);
    if (target.kind === "just") {
      yield* backgroundPerform({ kind: "clipboard:toggle", tabId: target.value });
    }
    return nothing();
  });
}

function warmOcr(): CmdProgram {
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
    const ok = written.ok && maybe(false, (response) => response.ok, written.value);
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
  "ocr:cancel": performed,
  ClearClips: performed,
  DeleteClip: performed,
  "ocr:progress": performed,
  SaveRunningJobs: performed,
  Reply: performed,
});
