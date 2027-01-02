import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import { assert, describe, expect, it } from "vitest";
import { COPY_SEP_STORAGE_KEY, SETTINGS_STORAGE_KEY } from "../../../shared/config";
import { asClipId, asJobId, clampRatio, just, nothing } from "../../../shared/model";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

const c1 = asClipId("clip-1");
const j1 = asJobId("job-1");
const sampleClip = { id: c1, text: "hello", thumb: nothing(), createdAt: 100 };

describe("TEA updateContent", () => {
  it("hydrates storage and updates reactive slices", () => {
    const [mHydrated] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "StorageHydrated",
      writingMode: just("v"),
      copySepId: just("newline"),
      clips: just([sampleClip]),
      runningJobs: just([
        { id: j1, status: "running", progress: clampRatio(0.5), thumb: nothing() },
      ]),
    });
    expect(mHydrated.writingMode).toBe("v");
    expect(mHydrated.copySepId).toBe("newline");
    expect(mHydrated.clips).toEqual([sampleClip]);
    expect(mHydrated.runningJobs).toHaveLength(1);

    const [mUnchanged] = updateContent(mHydrated, {
      kind: "StorageHydrated",
      writingMode: nothing(),
      copySepId: nothing(),
      clips: nothing(),
      runningJobs: nothing(),
    });
    expect(mUnchanged).toEqual(mHydrated);

    const [mClips] = updateContent(mHydrated, { kind: "ClipsChanged", items: [] });
    expect(mClips.clips).toEqual([]);
    const [mSep] = updateContent(mHydrated, { kind: "CopySepChanged", copySepId: "blank" });
    expect(mSep.copySepId).toBe("blank");
    const [mJobs] = updateContent(mHydrated, { kind: "RunningJobsChanged", jobs: [] });
    expect(mJobs.runningJobs).toEqual([]);
  });

  it("opens, toggles, and closes overlay and clipboard panels", () => {
    const [opened, openCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "overlay:toggle" }, "r1", OWN),
    });
    expect(opened.panel.kind).toBe("overlay");
    expect(openCmds).toEqual([
      { kind: "ocr:warm" },
      { kind: "Reply", callNo: "request:r1", response: { ok: true, open: true } },
    ]);

    const [toggledOff, offCmds] = updateContent(opened, {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "overlay:toggle" }, "r1", OWN),
    });
    expect(toggledOff.panel.kind).toBe("closed");
    expect(offCmds).toEqual([
      { kind: "Reply", callNo: "request:r1", response: { ok: true, open: false } },
    ]);

    const [explicitOpen, explicitCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Clipboard",
      msg: { kind: "StartOcr" },
    });
    expect(explicitOpen.panel.kind).toBe("overlay");
    expect(explicitCmds).toEqual([{ kind: "ocr:warm" }]);

    const [closedOverlay] = updateContent(explicitOpen, {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "overlay:close" }, "r1", OWN),
    });
    expect(closedOverlay.panel.kind).toBe("closed");
    expect(
      updateContent(INITIAL_CONTENT_MODEL, {
        kind: "Background",
        msg: receivedMsg(backgroundToContent, { kind: "overlay:close" }, "r1", OWN),
      })[0],
    ).toBe(INITIAL_CONTENT_MODEL);

    const [clipOpen] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1", OWN),
    });
    expect(clipOpen.panel.kind).toBe("clipboard");
    const [clipToggledOff] = updateContent(clipOpen, {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1", OWN),
    });
    expect(clipToggledOff.panel.kind).toBe("closed");

    const [clipExplicit] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Overlay",
      msg: { kind: "OpenClipboard" },
    });
    expect(clipExplicit.panel.kind).toBe("clipboard");
    const [clipClosed] = updateContent(clipExplicit, {
      kind: "Clipboard",
      msg: { kind: "Close" },
    });
    expect(clipClosed.panel.kind).toBe("closed");
    expect(
      updateContent(INITIAL_CONTENT_MODEL, { kind: "Clipboard", msg: { kind: "Close" } })[0],
    ).toBe(INITIAL_CONTENT_MODEL);
  });

  it("persists settings and clears/deletes clips", () => {
    const [dirModel, dirCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Overlay",
      msg: { kind: "ChangeWritingMode", writingMode: "v" },
    });
    expect(dirModel.writingMode).toBe("v");
    expect(dirCmds).toEqual([
      { kind: "WriteLocalExtensionStorage", items: { [SETTINGS_STORAGE_KEY]: { dir: "v" } } },
    ]);

    const [sepModel, sepCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Clipboard",
      msg: { kind: "ChangeCopySep", copySepId: "newline" },
    });
    expect(sepModel.copySepId).toBe("newline");
    expect(sepCmds).toEqual([
      { kind: "WriteLocalExtensionStorage", items: { [COPY_SEP_STORAGE_KEY]: "newline" } },
    ]);

    const [clipOpen] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "Overlay", msg: { kind: "OpenClipboard" } },
    );
    const [sel] = updateContent(clipOpen, {
      kind: "Clipboard",
      msg: { kind: "ToggleSelect", id: c1 },
    });
    const [cleared, clearCmds] = updateContent(sel, {
      kind: "Clipboard",
      msg: { kind: "ClearClips" },
    });
    expect(cleared.clips).toEqual([]);
    expect(cleared.panel.kind === "clipboard" && cleared.panel.selectedIds).toEqual([]);
    expect(clearCmds).toEqual([{ kind: "clips:clear" }]);

    const [clearedClosed] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "Clipboard", msg: { kind: "ClearClips" } },
    );
    expect(clearedClosed.panel.kind).toBe("closed");
  });

  it("marks and expires what was copied, and drops a clip once its delete is committed", () => {
    const [clipboardOpen] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "Overlay", msg: { kind: "OpenClipboard" } },
    );
    const [clipboardCopied] = updateContent(clipboardOpen, { kind: "ClipCopied", id: c1 });
    expect(clipboardCopied).not.toEqual(clipboardOpen);
    expect(updateContent(clipboardCopied, { kind: "ClipCopiedMarkExpired", id: c1 })[0]).toEqual(
      clipboardOpen,
    );
    const [clipboardBatchCopied] = updateContent(clipboardOpen, {
      kind: "SelectedClipsCopied",
      charCount: 5,
    });
    expect(clipboardBatchCopied).not.toEqual(clipboardOpen);
    expect(
      updateContent(clipboardBatchCopied, { kind: "SelectedClipsCopiedMarkExpired" })[0],
    ).toEqual(clipboardOpen);
    expect(
      updateContent(clipboardOpen, { kind: "ClipRemovalAnimationFinished", id: c1 })[0].clips,
    ).toEqual([]);
  });

  it("runs a selection through capture and progress to the toast that opens the clipboard", () => {
    const [s0] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Clipboard",
      msg: { kind: "StartOcr" },
    });
    const [sDown] = updateContent(s0, {
      kind: "Overlay",
      msg: { kind: "PointerDown", x: 0, y: 0 },
    });
    const [s1, s1Cmds] = updateContent(sDown, {
      kind: "Overlay",
      msg: { kind: "PointerUp", x: 40, y: 40 },
    });
    expect(s1Cmds[0]?.kind).toBe("WaitForRepaintWithoutExtensionUi");
    const [s2, s2Cmds] = updateContent(s1, {
      kind: "RepaintedWithoutExtensionUi",
      jobId: j1,
      rect: { x: 0, y: 0, width: 40, height: 40 },
      overlapsToast: false,
    });
    expect(s2Cmds.some((c) => c.kind === "CaptureAndRunOcr")).toBe(true);
    const [s3] = updateContent(s2, {
      kind: "Background",
      msg: receivedMsg(backgroundToContent, { kind: "ocr:screenshotTaken", jobId: j1 }, "r1", OWN),
    });
    const [s4] = updateContent(s3, {
      kind: "Background",
      msg: receivedMsg(
        backgroundToContent,
        { kind: "ocr:progress", jobId: j1, status: "認識中", progress: 0.5 },
        "r1",
        OWN,
      ),
    });
    expect(s4.toasts[0]?.kind).toBe("progress");
    const [s5] = updateContent(s4, {
      kind: "OcrReplyReceived",
      jobId: j1,
      response: just({ kind: "recognized", text: "abc", copied: true, thumb: nothing() }),
    });
    const okToastId = s5.toasts[0]?.id ?? "";
    expect(
      updateContent(s5, { kind: "Toast", msg: { kind: "ClickOk", id: okToastId } })[0].panel.kind,
    ).toBe("clipboard");
    const [sFade] = updateContent(s5, { kind: "ToastFadeStarted", id: okToastId });
    expect(sFade.toasts[0]?.leaving).toBe(true);
    const [sRem] = updateContent(sFade, { kind: "ToastRemoved", id: okToastId });
    expect(sRem.toasts).toEqual([]);
  });

  it("shows a failure or a fallback copy as a toast, and cancels a running job", () => {
    const [s2] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "RepaintedWithoutExtensionUi",
      jobId: j1,
      rect: { x: 0, y: 0, width: 40, height: 40 },
      overlapsToast: false,
    });
    const [sFail] = updateContent(s2, {
      kind: "OcrRequestFailed",
      jobId: j1,
      message: "boom",
    });
    expect(sFail.toasts[0]?.kind).toBe("error");
    const [sFallback] = updateContent(s2, {
      kind: "CopyFallbackFinished",
      jobId: j1,
      ok: true,
      charCount: 3,
    });
    expect(sFallback.toasts[0]?.kind).toBe("ok");
    const [, cancelCmds] = updateContent(s2, {
      kind: "Clipboard",
      msg: { kind: "CancelJob", jobId: j1 },
    });
    expect(cancelCmds.some((c) => c.kind === "ocr:cancel")).toBe(true);
    const [, cancelLatestCmds] = updateContent(s2, {
      kind: "Key",
      msg: { kind: "CancelLatestActiveJob" },
    });
    expect(cancelLatestCmds.some((c) => c.kind === "ocr:cancel")).toBe(true);
  });

  it("keeps the viewport it is told, and the same model when nothing changed", () => {
    const [resized, cmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "ViewportResized",
      width: 1280,
      height: 800,
    });
    expect(resized.viewport).toEqual({ width: 1280, height: 800 });
    expect(cmds).toEqual([]);
    expect(updateContent(resized, { kind: "ViewportResized", width: 1280, height: 800 })[0]).toBe(
      resized,
    );
  });
});
