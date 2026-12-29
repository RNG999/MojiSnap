import { just, noCmd, nothing, type Rect, type Transition } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import { handleSelectRect } from "./ocr";
import { INITIAL_OVERLAY_UI, type ContentModel } from "./state";

function computeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  return {
    x: Math.min(x1, x2),
    y: Math.min(y1, y2),
    width: Math.abs(x2 - x1),
    height: Math.abs(y2 - y1),
  };
}

function overlapsToastArea(
  rect: Rect,
  toastCount: number,
  viewportWidth: number,
  viewportHeight: number,
): boolean {
  const toastLeft = viewportWidth - 280;
  const toastTop = viewportHeight - Math.max(84, toastCount * 44 + 44);
  return rect.x + rect.width > toastLeft && rect.y + rect.height > toastTop;
}

export function toggleOverlayPanel(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "overlay") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    overlay: { ...model.overlay, panelOpen: !model.overlay.panelOpen },
  });
}

export function overlayPointerDown(
  model: ContentModel,
  x: number,
  y: number,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "overlay") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    overlay: {
      panelOpen: false,
      dragging: true,
      startX: x,
      startY: y,
      guide: { x, y, visible: true },
      rect: just({ x, y, width: 0, height: 0 }),
    },
  });
}

export function overlayPointerMove(
  model: ContentModel,
  x: number,
  y: number,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "overlay") {
    return noCmd(model);
  }
  if (!model.overlay.dragging) {
    return noCmd({
      ...model,
      overlay: { ...model.overlay, guide: { x, y, visible: true } },
    });
  }
  return noCmd({
    ...model,
    overlay: {
      ...model.overlay,
      guide: { x, y, visible: true },
      rect: just(computeRect(model.overlay.startX, model.overlay.startY, x, y)),
    },
  });
}

export function overlayPointerUp(
  model: ContentModel,
  x: number,
  y: number,
  viewportWidth: number,
  viewportHeight: number,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "overlay" || !model.overlay.dragging) {
    return noCmd(model);
  }
  const finalRect = computeRect(model.overlay.startX, model.overlay.startY, x, y);
  const resetModel: ContentModel = {
    ...model,
    overlay: { ...INITIAL_OVERLAY_UI },
  };
  if (finalRect.width < 10 || finalRect.height < 10) {
    return noCmd(resetModel);
  }
  return handleSelectRect(
    resetModel,
    finalRect,
    overlapsToastArea(finalRect, model.toasts.length, viewportWidth, viewportHeight),
  );
}

export function overlayPointerCancel(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "overlay") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    overlay: { ...model.overlay, dragging: false, rect: nothing() },
  });
}

export function overlayHideGuide(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "overlay" || model.overlay.dragging || !model.overlay.guide.visible) {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    overlay: { ...model.overlay, guide: { ...model.overlay.guide, visible: false } },
  });
}
