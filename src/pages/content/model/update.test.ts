import { describe, expect, it } from "vitest";
import { COPY_SEP_STORAGE_KEY, SETTINGS_STORAGE_KEY } from "../../../shared/config";
import { asClipId, asJobId, clampRatio, just, nothing } from "../../../shared/model";
import { keydownToMsg } from "./keymap";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";

const c1 = asClipId("clip-1");
const j1 = asJobId("job-1");
const sampleClip = { id: c1, text: "hello", thumb: nothing(), createdAt: 100 };

describe("TEA updateContent", () => {
  it("hydrates storage and updates reactive slices", () => {
    const [mHydrated] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "StorageHydrated",
      dir: just("v"),
      copySepId: just("newline"),
      clips: just([sampleClip]),
      runningJobs: just([
        { id: j1, status: "running", progress: clampRatio(0.5), thumb: nothing() },
      ]),
    });
    expect(mHydrated.dir).toBe("v");
    expect(mHydrated.copySepId).toBe("newline");
    expect(mHydrated.clips).toEqual([sampleClip]);
    expect(mHydrated.runningJobs).toHaveLength(1);

    const [mUnchanged] = updateContent(mHydrated, {
      kind: "StorageHydrated",
      dir: nothing(),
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
    const [opened, openCmds] = updateContent(INITIAL_CONTENT_MODEL, { kind: "ToggleOverlay" });
    expect(opened.panel.kind).toBe("overlay");
    expect(openCmds).toEqual([{ kind: "SendRuntimeMessage", message: { kind: "ocr:warm" } }]);

    const [toggledOff, offCmds] = updateContent(opened, { kind: "ToggleOverlay" });
    expect(toggledOff.panel.kind).toBe("closed");
    expect(offCmds).toEqual([]);

    const [explicitOpen, explicitCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "OpenOverlay",
    });
    expect(explicitOpen.panel.kind).toBe("overlay");
    expect(explicitCmds).toEqual([{ kind: "SendRuntimeMessage", message: { kind: "ocr:warm" } }]);

    const [closedOverlay] = updateContent(explicitOpen, { kind: "CloseOverlay" });
    expect(closedOverlay.panel.kind).toBe("closed");
    expect(updateContent(INITIAL_CONTENT_MODEL, { kind: "CloseOverlay" })[0]).toBe(
      INITIAL_CONTENT_MODEL,
    );

    const [clipOpen] = updateContent(INITIAL_CONTENT_MODEL, { kind: "ToggleClipboard" });
    expect(clipOpen.panel.kind).toBe("clipboard");
    const [clipToggledOff] = updateContent(clipOpen, { kind: "ToggleClipboard" });
    expect(clipToggledOff.panel.kind).toBe("closed");

    const [clipExplicit] = updateContent(INITIAL_CONTENT_MODEL, { kind: "OpenClipboard" });
    expect(clipExplicit.panel.kind).toBe("clipboard");
    const [clipClosed] = updateContent(clipExplicit, { kind: "CloseClipboard" });
    expect(clipClosed.panel.kind).toBe("closed");
    expect(updateContent(INITIAL_CONTENT_MODEL, { kind: "CloseClipboard" })[0]).toBe(
      INITIAL_CONTENT_MODEL,
    );
  });

  it("persists settings and clears/deletes clips", () => {
    const [dirModel, dirCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "ChangeDir",
      dir: "v",
    });
    expect(dirModel.dir).toBe("v");
    expect(dirCmds).toEqual([
      { kind: "WriteLocalStorage", items: { [SETTINGS_STORAGE_KEY]: { dir: "v" } } },
    ]);

    const [sepModel, sepCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "ChangeCopySep",
      copySepId: "newline",
    });
    expect(sepModel.copySepId).toBe("newline");
    expect(sepCmds).toEqual([
      { kind: "WriteLocalStorage", items: { [COPY_SEP_STORAGE_KEY]: "newline" } },
    ]);

    const [clipOpen] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "OpenClipboard" },
    );
    const [sel] = updateContent(clipOpen, { kind: "ClipboardToggleSelect", id: c1 });
    const [cleared, clearCmds] = updateContent(sel, { kind: "ClearClips" });
    expect(cleared.clips).toEqual([]);
    expect(cleared.panel.kind === "clipboard" && cleared.panel.selectedIds).toEqual([]);
    expect(clearCmds).toEqual([{ kind: "SendRuntimeMessage", message: { kind: "clips:clear" } }]);

    const [clearedClosed] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "ClearClips" },
    );
    expect(clearedClosed.panel.kind).toBe("closed");
  });

  it("routes overlay, clipboard, OCR, and toast messages to their sub-reducers", () => {
    const [ov] = updateContent(INITIAL_CONTENT_MODEL, { kind: "OpenOverlay" });
    const [ov1] = updateContent(ov, { kind: "OverlayTogglePanel" });
    expect(ov1.panel.kind === "overlay" && ov1.panel.panelOpen).toBe(true);
    const [ov2] = updateContent(ov1, { kind: "OverlayPointerDown", x: 10, y: 10 });
    const [ov3] = updateContent(ov2, { kind: "OverlayPointerMove", x: 50, y: 50 });
    const [ov4] = updateContent(ov3, { kind: "OverlayPointerCancel" });
    const [ov5] = updateContent(ov4, { kind: "OverlayHideGuide" });
    expect(ov5.panel.kind === "overlay" && ov5.panel.guide.visible).toBe(false);
    const [ovDown] = updateContent(ov, { kind: "OverlayPointerDown", x: 10, y: 10 });
    const [, upCmds] = updateContent(ovDown, {
      kind: "OverlayPointerUp",
      x: 80,
      y: 80,
    });
    expect(upCmds[0]?.kind).toBe("WaitCleanPaint");

    const [cb] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "OpenClipboard" },
    );
    const [cb1] = updateContent(cb, { kind: "ClipboardToggleSelect", id: c1 });
    expect(updateContent(cb1, { kind: "ClipboardBatchCopy" })[1][0]?.kind).toBe("CopyBatchClips");
    expect(updateContent(cb1, { kind: "ClipboardClearSelection" })[0].panel.kind).toBe("clipboard");
    const [cbPrev] = updateContent(cb, { kind: "ClipboardTogglePreview", id: c1 });
    expect(updateContent(cbPrev, { kind: "ClipboardClosePreview" })[0].panel.kind).toBe(
      "clipboard",
    );
    expect(updateContent(cb, { kind: "ClipboardCopyOne", item: sampleClip })[1][0]?.kind).toBe(
      "CopyClipItem",
    );
    const [cbCopied] = updateContent(cb, { kind: "ClipboardCopiedOne", id: c1 });
    expect(updateContent(cbCopied, { kind: "ClipboardClearCopiedOne", id: c1 })[0].panel.kind).toBe(
      "clipboard",
    );
    const [cbBatch] = updateContent(cb, { kind: "ClipboardBatchCopied", charCount: 5 });
    expect(updateContent(cbBatch, { kind: "ClipboardClearBatchCopied" })[0].panel.kind).toBe(
      "clipboard",
    );
    const [cbZoom] = updateContent(cb, { kind: "ClipboardZoom", src: "x" });
    expect(updateContent(cbZoom, { kind: "ClipboardCloseZoom" })[0].panel.kind).toBe("clipboard");
    expect(updateContent(cb, { kind: "DeleteClip", id: c1 })[1][0]?.kind).toBe("DispatchAfter");
    expect(updateContent(cb, { kind: "DeleteClipCommitted", id: c1 })[0].clips).toEqual([]);

    const [s0] = updateContent(INITIAL_CONTENT_MODEL, { kind: "OpenOverlay" });
    const [sDown] = updateContent(s0, { kind: "OverlayPointerDown", x: 0, y: 0 });
    const [s1, s1Cmds] = updateContent(sDown, {
      kind: "OverlayPointerUp",
      x: 40,
      y: 40,
    });
    expect(s1Cmds[0]?.kind).toBe("WaitCleanPaint");
    const [s2, s2Cmds] = updateContent(s1, {
      kind: "CleanPaintReady",
      jobId: j1,
      rect: { x: 0, y: 0, width: 40, height: 40 },
      overlapsToast: false,
    });
    expect(s2Cmds.some((c) => c.kind === "CaptureAndRunOcr")).toBe(true);
    const [s3] = updateContent(s2, { kind: "OcrCaptured", jobId: j1 });
    const [s4] = updateContent(s3, {
      kind: "OcrProgress",
      jobId: j1,
      status: "認識中",
      progress: 0.5,
    });
    expect(s4.toasts[0]?.kind).toBe("progress");
    const [s5] = updateContent(s4, {
      kind: "OcrResponseReceived",
      jobId: j1,
      response: just({ kind: "ok", text: "abc", copied: true, thumb: nothing() }),
    });
    const okToastId = s5.toasts[0]?.id ?? "";
    expect(updateContent(s5, { kind: "ClickOkToast", id: okToastId })[0].panel.kind).toBe(
      "clipboard",
    );
    const [sFade] = updateContent(s5, { kind: "ToastFadeStarted", id: okToastId });
    expect(sFade.toasts[0]?.leaving).toBe(true);
    const [sRem] = updateContent(sFade, { kind: "ToastRemoved", id: okToastId });
    expect(sRem.toasts).toEqual([]);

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
    const [, cancelCmds] = updateContent(s2, { kind: "CancelJob", jobId: j1 });
    expect(cancelCmds.some((c) => c.kind === "SendRuntimeMessage")).toBe(true);
    const [, cancelLatestCmds] = updateContent(s2, { kind: "CancelLatestActiveJob" });
    expect(cancelLatestCmds.some((c) => c.kind === "SendRuntimeMessage")).toBe(true);
  });

  it("resolves keyboard shortcuts purely across overlay, clipboard, and active-job states", () => {
    const [ov] = updateContent(INITIAL_CONTENT_MODEL, { kind: "OpenOverlay" });
    expect(keydownToMsg(ov, "Escape", false)).toEqual(just({ kind: "CloseOverlay" }));
    expect(keydownToMsg(ov, "v", false)).toEqual(just({ kind: "ChangeDir", dir: "h" }));
    expect(keydownToMsg(ov, "c", false)).toEqual(just({ kind: "OpenClipboard" }));
    expect(keydownToMsg(ov, "c", true)).toEqual(nothing());

    const [ovPanel] = updateContent(ov, { kind: "OverlayTogglePanel" });
    expect(keydownToMsg(ovPanel, "Escape", false)).toEqual(just({ kind: "OverlayTogglePanel" }));

    const [cb] = updateContent(
      { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
      { kind: "OpenClipboard" },
    );
    expect(keydownToMsg(cb, "ArrowDown", false)).toEqual(
      just({ kind: "ClipboardMoveFocus", delta: 1 }),
    );
    expect(keydownToMsg(cb, "ArrowUp", false, true)).toEqual(
      just({ kind: "ClipboardMoveFocus", delta: -1 }),
    );
    expect(keydownToMsg(cb, "Enter", false)).toEqual(nothing());
    expect(keydownToMsg(cb, "Enter", false, true)).toEqual(
      just({ kind: "ClipboardConfirmSearch" }),
    );
    const [cbConfirmed, confirmCmds] = updateContent(cb, { kind: "ClipboardConfirmSearch" });
    expect(cbConfirmed.panel.kind === "clipboard" && cbConfirmed.panel.focusedId).toEqual(just(c1));
    expect(confirmCmds).toEqual([
      { kind: "BlurClipboardSearch" },
      { kind: "ScrollFocusedClipIntoView", delayMs: 0 },
    ]);
    const [cbFocused] = updateContent(cb, { kind: "ClipboardMoveFocus", delta: 1 });
    expect(keydownToMsg(cbFocused, "Enter", false)).toEqual(
      just({ kind: "ClipboardActivateFocused", mode: "copy" }),
    );
    expect(keydownToMsg(cbFocused, " ", false)).toEqual(
      just({ kind: "ClipboardActivateFocused", mode: "select" }),
    );
    expect(keydownToMsg(cbFocused, " ", false, true)).toEqual(nothing());
    expect(keydownToMsg(cbFocused, "p", false)).toEqual(
      just({ kind: "ClipboardActivateFocused", mode: "preview" }),
    );
    expect(keydownToMsg(cbFocused, "p", false, true)).toEqual(nothing());
    const [cbSel] = updateContent(cbFocused, { kind: "ClipboardActivateFocused", mode: "select" });
    expect(keydownToMsg(cbSel, "Enter", false)).toEqual(just({ kind: "ClipboardBatchCopy" }));
    expect(updateContent(cbFocused, { kind: "ClipboardActivateFocused", mode: "copy" })[1]).toEqual(
      [{ kind: "CopyClipItem", id: c1, text: "hello" }],
    );
    expect(keydownToMsg(cb, "s", false)).toEqual(just({ kind: "OpenOverlay" }));
    expect(keydownToMsg(cb, "s", false, true)).toEqual(nothing());
    expect(keydownToMsg(cb, "/", false)).toEqual(just({ kind: "ClipboardFocusSearch" }));
    expect(keydownToMsg(cb, "/", false, true)).toEqual(nothing());
    expect(keydownToMsg(cb, "Escape", false)).toEqual(just({ kind: "CloseClipboard" }));
    expect(keydownToMsg(cb, "Escape", false, true)).toEqual(just({ kind: "ClipboardBlurSearch" }));
    expect(updateContent(cb, { kind: "ClipboardFocusSearch" })[1]).toEqual([
      { kind: "FocusClipboardSearch" },
    ]);
    expect(updateContent(cb, { kind: "ClipboardBlurSearch" })[1]).toEqual([
      { kind: "BlurClipboardSearch" },
    ]);
    const [cbSearch] = updateContent(cb, { kind: "ClipboardSearchChanged", query: "猫" });
    expect(keydownToMsg(cbSearch, "Escape", false, true)).toEqual(
      just({ kind: "ClipboardClearSearch" }),
    );
    const [cbCleared] = updateContent(cbSearch, { kind: "ClipboardClearSearch" });
    expect(cbCleared.panel.kind === "clipboard" && cbCleared.panel.searchQuery).toBe("");
    const [cbPrev] = updateContent(cbSearch, { kind: "ClipboardTogglePreview", id: c1 });
    expect(keydownToMsg(cbPrev, "Escape", false)).toEqual(just({ kind: "ClipboardClosePreview" }));
    const [cbZoom] = updateContent(cbPrev, { kind: "ClipboardZoom", src: "img" });
    expect(keydownToMsg(cbZoom, "Escape", false)).toEqual(just({ kind: "ClipboardCloseZoom" }));
    expect(keydownToMsg(cbZoom, "s", false)).toEqual(nothing());

    const [active] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "CleanPaintReady",
      jobId: j1,
      rect: { x: 0, y: 0, width: 40, height: 40 },
      overlapsToast: false,
    });
    expect(keydownToMsg(active, "Escape", false)).toEqual(just({ kind: "CancelLatestActiveJob" }));
    expect(keydownToMsg(INITIAL_CONTENT_MODEL, "Escape", false)).toEqual(nothing());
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
