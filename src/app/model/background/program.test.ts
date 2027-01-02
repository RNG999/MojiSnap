import { jobCallNo, receivedMsg, contentToBackground } from "../../../entities/messaging";
import { assert, describe, expect, it } from "vitest";
import { interpret } from "../../../shared/api";
import {
  asJobId,
  err,
  isNonEmptyRect,
  just,
  nothing,
  ok,
  toNonEmptyText,
  type AsyncHandler,
} from "../../../shared/model";
import type { BackgroundCmd } from "./cmd";
import type { BackgroundOp, BackgroundSignature } from "./signature";
import { backgroundCmdProgram, backgroundKilledProgram } from "./program";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

type BackgroundOutcomes = {
  readonly [K in keyof BackgroundSignature]: BackgroundSignature[K]["out"];
};

type Scripted = Partial<BackgroundOutcomes>;

/** Handlers that touch nothing: they record each op and give its outcome from the script. */
function recording(script: Scripted, ops: BackgroundOp[]): AsyncHandler<BackgroundSignature> {
  const scriptedOr =
    <K extends BackgroundOp["kind"]>(kind: K, fallback: BackgroundOutcomes[K]) =>
    (op: BackgroundOp) => {
      ops.push(op);
      return script[kind] ?? fallback;
    };
  return {
    SaveRunningJobs: scriptedOr("SaveRunningJobs", undefined),
    ReadActiveTab: scriptedOr("ReadActiveTab", nothing()),
    InjectContentScript: scriptedOr("InjectContentScript", true),
    "overlay:toggle": scriptedOr("overlay:toggle", ok(just({ ok: true, open: true }))),
    CaptureVisibleTab: scriptedOr("CaptureVisibleTab", ok("data:image/png;base64,AA==")),
    "overlay:close": scriptedOr("overlay:close", undefined),
    "clips:toggle": scriptedOr("clips:toggle", undefined),
    "ocr:screenshotTaken": scriptedOr("ocr:screenshotTaken", undefined),
    "ocr:progress": scriptedOr("ocr:progress", undefined),
    EnsureOffscreen: scriptedOr("EnsureOffscreen", ok(undefined)),
    "ocr:run": scriptedOr("ocr:run", ok(nothing())),
    "ocr:cancel": scriptedOr("ocr:cancel", undefined),
    "ocr:warm": scriptedOr("ocr:warm", undefined),
    "clipboard:write": scriptedOr("clipboard:write", ok(just({ ok: true }))),
    AppendClip: scriptedOr("AppendClip", undefined),
    DeleteClip: scriptedOr("DeleteClip", undefined),
    EditClip: scriptedOr("EditClip", undefined),
    RevertClipToExtracted: scriptedOr("RevertClipToExtracted", undefined),
    ClearClips: scriptedOr("ClearClips", undefined),
    Reply: scriptedOr("Reply", undefined),
  };
}

const jobId = asJobId("job-1");
const rect = { x: 0, y: 0, width: 10, height: 10 };

function captureCmd(): BackgroundCmd {
  if (!isNonEmptyRect(rect)) {
    throw new Error("the sample rect must have an area");
  }
  return {
    kind: "RunCaptureFlow",
    jobId,
    tabId: 1,
    windowId: 2,
    rect,
    scale: { kind: "viewport", size: { width: 800, height: 600 } },
    writingMode: "auto",
  };
}

async function run(cmd: BackgroundCmd, script: Scripted = {}) {
  const ops: BackgroundOp[] = [];
  const endMsg = await interpret(backgroundCmdProgram(cmd), recording(script, ops), undefined);
  return { trace: ops.map((op) => op.kind), ops, endMsg };
}

const writeCallNo = receivedMsg(
  contentToBackground,
  { kind: "clipboard:write", text: "写し" },
  "r1",
  OWN,
).callNo;

describe("backgroundCmdProgram", () => {
  it("captures, tells the tab, prepares the offscreen document and runs OCR, in that order", async () => {
    const response = { kind: "cancelled" } as const;
    const { trace, endMsg } = await run(captureCmd(), { "ocr:run": ok(just(response)) });
    expect(trace).toEqual([
      "CaptureVisibleTab",
      "ocr:screenshotTaken",
      "EnsureOffscreen",
      "ocr:run",
    ]);
    expect(endMsg).toEqual(just({ kind: "CaptureCompleted", jobId, response }));
  });

  it("stops at the first failing step and reports it", async () => {
    const shot = await run(captureCmd(), { CaptureVisibleTab: err("capture denied") });
    expect(shot.trace).toEqual(["CaptureVisibleTab"]);
    expect(shot.endMsg).toEqual(just({ kind: "CaptureFailed", jobId, error: "capture denied" }));

    const offscreen = await run(captureCmd(), { EnsureOffscreen: err("no document") });
    expect(offscreen.trace).toEqual([
      "CaptureVisibleTab",
      "ocr:screenshotTaken",
      "EnsureOffscreen",
    ]);
    expect(offscreen.endMsg).toEqual(just({ kind: "CaptureFailed", jobId, error: "no document" }));
  });

  it("saves the clip, if there is one, before replying", async () => {
    const reply = {
      kind: "ReplyCapture",
      jobId,
      response: { kind: "cancelled" },
    } as const;
    expect((await run({ ...reply, clip: nothing() })).trace).toEqual(["Reply"]);
    const text = toNonEmptyText("認識テキスト");
    expect(text.kind).toBe("just");
    if (text.kind === "just") {
      const clip = just({ text: text.value, thumb: nothing() });
      expect((await run({ ...reply, clip })).trace).toEqual(["AppendClip", "Reply"]);
    }
  });

  it("runs a command that is an operation as that operation, without a message", async () => {
    const { trace, endMsg } = await run({ kind: "ocr:cancel", target: "offscreen", jobId });
    expect(trace).toEqual(["ocr:cancel"]);
    expect(endMsg).toEqual(nothing());
  });

  const page = just({ id: 7, url: just("https://example.com") });

  it("puts the content script in the tab, closes the overlay of another tab, then toggles", async () => {
    const first = await run({ kind: "ToggleOverlay", tab: page, overlayTabId: nothing() });
    expect(first.trace).toEqual(["InjectContentScript", "overlay:toggle"]);
    expect(first.endMsg).toEqual(just({ kind: "OverlayToggled", tabId: 7, open: true }));

    const same = await run({ kind: "ToggleOverlay", tab: page, overlayTabId: just(7) });
    expect(same.trace).toEqual(["InjectContentScript", "overlay:toggle"]);

    const other = await run(
      { kind: "ToggleOverlay", tab: page, overlayTabId: just(3) },
      { "overlay:toggle": ok(just({ ok: true, open: false })) },
    );
    expect(other.ops).toEqual([
      { kind: "InjectContentScript", tabId: 7 },
      { kind: "overlay:close", tabId: 3 },
      { kind: "overlay:toggle", tabId: 7 },
    ]);
    expect(other.endMsg).toEqual(just({ kind: "OverlayToggled", tabId: 7, open: false }));
  });

  it("leaves a tab alone when its URL cannot take a script or the injection fails", async () => {
    const internal = just({ id: 7, url: just("chrome://extensions") });
    const refused = await run({ kind: "ToggleOverlay", tab: internal, overlayTabId: just(3) });
    expect(refused.trace).toEqual([]);
    expect(refused.endMsg).toEqual(nothing());

    const blocked = await run(
      { kind: "ToggleClipPanel", tab: page },
      { InjectContentScript: false },
    );
    expect(blocked.trace).toEqual(["InjectContentScript"]);
  });

  it("asks for the active tab when the event names none", async () => {
    const none = await run({ kind: "ToggleClipPanel", tab: nothing() });
    expect(none.trace).toEqual(["ReadActiveTab"]);

    const active = await run(
      { kind: "ToggleClipPanel", tab: nothing() },
      { ReadActiveTab: just({ id: 9, url: nothing() }) },
    );
    expect(active.ops).toEqual([
      { kind: "ReadActiveTab" },
      { kind: "InjectContentScript", tabId: 9 },
      { kind: "clips:toggle", tabId: 9 },
    ]);
  });

  it("warms OCR only once the offscreen document is there", async () => {
    expect((await run({ kind: "WarmOcrEngine" })).trace).toEqual(["EnsureOffscreen", "ocr:warm"]);
    const failed = await run({ kind: "WarmOcrEngine" }, { EnsureOffscreen: err("no document") });
    expect(failed.trace).toEqual(["EnsureOffscreen"]);
  });

  it("always replies to a clipboard request, with false when the document cannot be made", async () => {
    const cmd: BackgroundCmd = { kind: "WriteClipboard", callNo: writeCallNo, text: "写し" };
    const copied = await run(cmd);
    expect(copied.ops).toEqual([
      { kind: "EnsureOffscreen" },
      { kind: "clipboard:write", target: "offscreen", text: "写し" },
      { kind: "Reply", callNo: writeCallNo, response: { ok: true } },
    ]);
    const failed = await run(cmd, { EnsureOffscreen: err("no document") });
    expect(failed.ops).toEqual([
      { kind: "EnsureOffscreen" },
      { kind: "Reply", callNo: writeCallNo, response: { ok: false } },
    ]);
  });
});

async function runKilled(cmd: BackgroundCmd) {
  const ops: BackgroundOp[] = [];
  const program = backgroundKilledProgram("handler broke")(cmd);
  return { ops, endMsg: await interpret(program, recording({}, ops), undefined) };
}

describe("backgroundKilledProgram", () => {
  it("ends a killed capture as a failed one, with the signal as its error", async () => {
    const { ops, endMsg } = await runKilled(captureCmd());
    expect(ops).toEqual([]);
    expect(endMsg).toEqual(just({ kind: "CaptureFailed", jobId, error: "handler broke" }));
  });

  it("still replies with the response of a capture whose clip could not be kept", async () => {
    const response = { kind: "cancelled" } as const;
    const { ops, endMsg } = await runKilled({
      kind: "ReplyCapture",
      jobId,
      response,
      clip: nothing(),
    });
    expect(ops).toEqual([{ kind: "Reply", callNo: jobCallNo(jobId), response }]);
    expect(endMsg).toEqual(nothing());
  });

  it("replies to a killed clipboard write that it did not work", async () => {
    const { ops } = await runKilled({
      kind: "WriteClipboard",
      callNo: writeCallNo,
      text: "写し",
    });
    expect(ops).toEqual([{ kind: "Reply", callNo: writeCallNo, response: { ok: false } }]);
  });

  it("does nothing for a command that holds no job and no call", async () => {
    const { ops, endMsg } = await runKilled({ kind: "WarmOcrEngine" });
    expect(ops).toEqual([]);
    expect(endMsg).toEqual(nothing());
  });
});
