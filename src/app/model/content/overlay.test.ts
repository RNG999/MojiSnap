import { describe, expect, it } from "vitest";
import {
  overlayHideGuide,
  overlayPointerCancel,
  overlayPointerDown,
  overlayPointerMove,
  overlayPointerUp,
} from "./overlay";
import { INITIAL_CONTENT_MODEL, INITIAL_OVERLAY_PANEL, type ContentModel } from "./state";

const openOverlayModel: ContentModel = {
  ...INITIAL_CONTENT_MODEL,
  panel: INITIAL_OVERLAY_PANEL,
};

describe("content overlay transitions", () => {
  it("normalizes reverse drag coordinates and cancels selections smaller than 10px", () => {
    const [m1] = overlayPointerDown(openOverlayModel, 200, 150);
    const [m2] = overlayPointerMove(m1, 100, 90);
    expect(m2.panel.kind === "overlay" && m2.panel.drag).toEqual({
      kind: "dragging",
      startX: 200,
      startY: 150,
      rect: { x: 100, y: 90, width: 100, height: 60 },
    });

    const [mSmall, cSmall] = overlayPointerUp(m1, 205, 155, 1280, 800);
    expect(mSmall.panel.kind).toBe("overlay");
    expect(cSmall).toEqual([]);
  });

  it("emits WaitCleanPaint with overlapsToast when dragging over toast corner", () => {
    const [m1] = overlayPointerDown(openOverlayModel, 1050, 720);
    const [m2, cmds] = overlayPointerUp(m1, 1200, 790, 1280, 800);
    expect(m2.panel.kind).toBe("closed");
    expect(m2.toastHiddenForCapture).toBe(true);
    expect(cmds).toEqual([
      {
        kind: "WaitCleanPaint",
        rect: { x: 1050, y: 720, width: 150, height: 70 },
        overlapsToast: true,
      },
    ]);
  });

  it("cancels active drag and hides guide only when idle", () => {
    const [m1] = overlayPointerDown(openOverlayModel, 50, 50);
    const [mStillVisible] = overlayHideGuide(m1);
    expect(mStillVisible.panel.kind === "overlay" && mStillVisible.panel.guide.visible).toBe(true);

    const [mCanceled] = overlayPointerCancel(m1);
    expect(mCanceled.panel.kind === "overlay" && mCanceled.panel.drag.kind).toBe("idle");

    const [mHidden] = overlayHideGuide(mCanceled);
    expect(mHidden.panel.kind === "overlay" && mHidden.panel.guide.visible).toBe(false);
  });
});
