import { describe, expect, it } from "vitest";
import { nothing } from "../../../shared/model";
import {
  overlayHideGuide,
  overlayPointerCancel,
  overlayPointerDown,
  overlayPointerMove,
  overlayPointerUp,
  toggleOverlayPanel,
} from "./overlay";
import { INITIAL_CONTENT_MODEL, INITIAL_OVERLAY_PANEL, type ContentModel } from "./state";

const openOverlayModel: ContentModel = {
  ...INITIAL_CONTENT_MODEL,
  viewport: { width: 1280, height: 800 },
  panel: INITIAL_OVERLAY_PANEL,
};

describe("content overlay transitions", () => {
  it("toggles overlay settings panel and ignores all overlay actions when panel is closed", () => {
    const [mOpen] = toggleOverlayPanel(openOverlayModel);
    expect(mOpen.panel.kind === "overlay" && mOpen.panel.panelOpen).toBe(true);
    const [mClosed] = toggleOverlayPanel(mOpen);
    expect(mClosed.panel.kind === "overlay" && mClosed.panel.panelOpen).toBe(false);

    const closed = INITIAL_CONTENT_MODEL;
    expect(toggleOverlayPanel(closed)).toEqual([closed, []]);
    expect(overlayPointerDown(closed, 10, 20)).toEqual([closed, []]);
    expect(overlayPointerMove(closed, 10, 20)).toEqual([closed, []]);
    expect(overlayPointerUp(closed, 10, 20)).toEqual([closed, []]);
    expect(overlayPointerCancel(closed)).toEqual([closed, []]);
    expect(overlayHideGuide(closed)).toEqual([closed, []]);
  });

  it("updates guide on idle move, normalizes reverse drag, and enforces 10x10 minimum size", () => {
    const [mHover] = overlayPointerMove(openOverlayModel, 30, 40);
    expect(mHover.panel.kind === "overlay" && mHover.panel.guide).toEqual({
      x: 30,
      y: 40,
      visible: true,
    });
    expect(overlayPointerUp(mHover, 100, 100)).toEqual([mHover, []]);

    const [m1] = overlayPointerDown(openOverlayModel, 200, 150);
    expect(m1.panel.kind === "overlay" && m1.panel.panelOpen).toBe(false);
    const [m2] = overlayPointerMove(m1, 100, 90);
    expect(m2.panel.kind === "overlay" && m2.panel.drag).toEqual({
      kind: "dragging",
      startX: 200,
      startY: 150,
      rect: { x: 100, y: 90, width: 100, height: 60 },
    });

    // Width < 10 or height < 10 resets overlay without starting OCR
    expect(overlayPointerUp(m1, 209, 170)[1]).toEqual([]);
    expect(overlayPointerUp(m1, 220, 159)[1]).toEqual([]);

    // Exact 10x10 boundary succeeds and does not overlap toast at top-left
    const [mOk, cOk] = overlayPointerUp(m1, 210, 160);
    expect(mOk.panel.kind).toBe("closed");
    expect(mOk.toastHiddenForCapture).toBe(false);
    expect(cOk).toEqual([
      {
        kind: "WaitForRepaintWithoutExtensionUi",
        rect: { x: 200, y: 150, width: 10, height: 10 },
        overlapsToast: false,
      },
    ]);
  });

  it("computes toast overlap based on toast count and viewport dimensions", () => {
    const [m1] = overlayPointerDown(openOverlayModel, 1050, 720);
    const [m2, cmds] = overlayPointerUp(m1, 1200, 790);
    expect(m2.panel.kind).toBe("closed");
    expect(m2.toastHiddenForCapture).toBe(true);
    expect(cmds).toEqual([
      {
        kind: "WaitForRepaintWithoutExtensionUi",
        rect: { x: 1050, y: 720, width: 150, height: 70 },
        overlapsToast: true,
      },
    ]);

    // With 3 toasts: toastTop = 800 - (3 * 44 + 44) = 624, so bottom=650 overlaps
    const manyToastsModel: ContentModel = {
      ...openOverlayModel,
      toasts: [
        { id: "t1", kind: "ok", message: "a", meta: nothing(), leaving: false },
        { id: "t2", kind: "ok", message: "b", meta: nothing(), leaving: false },
        { id: "t3", kind: "ok", message: "c", meta: nothing(), leaving: false },
      ],
    };
    const [m3] = overlayPointerDown(manyToastsModel, 1010, 600);
    const [, cmdsMany] = overlayPointerUp(m3, 1050, 650);
    expect(cmdsMany).toEqual([
      {
        kind: "WaitForRepaintWithoutExtensionUi",
        rect: { x: 1010, y: 600, width: 40, height: 50 },
        overlapsToast: true,
      },
    ]);
  });

  it("cancels active drag and hides guide only when idle and currently visible", () => {
    const [m1] = overlayPointerDown(openOverlayModel, 50, 50);
    const [mStillVisible] = overlayHideGuide(m1);
    expect(mStillVisible.panel.kind === "overlay" && mStillVisible.panel.guide.visible).toBe(true);

    const [mCanceled] = overlayPointerCancel(m1);
    expect(mCanceled.panel.kind === "overlay" && mCanceled.panel.drag.kind).toBe("idle");

    const [mHidden] = overlayHideGuide(mCanceled);
    expect(mHidden.panel.kind === "overlay" && mHidden.panel.guide.visible).toBe(false);
    // Already hidden guide returns unchanged model
    expect(overlayHideGuide(mHidden)).toEqual([mHidden, []]);
  });
});
