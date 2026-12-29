import { noCmd, type Rect, type Transition } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import { handleSelectRect } from "./ocr";
import { INITIAL_OVERLAY_PANEL, type ContentModel } from "./state";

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
  if (model.panel.kind !== "overlay") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    panel: { ...model.panel, panelOpen: !model.panel.panelOpen },
  });
}

export function overlayPointerDown(
  model: ContentModel,
  x: number,
  y: number,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "overlay") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    panel: {
      kind: "overlay",
      panelOpen: false,
      drag: { kind: "dragging", startX: x, startY: y, rect: { x, y, width: 0, height: 0 } },
      guide: { x, y, visible: true },
    },
  });
}

export function overlayPointerMove(
  model: ContentModel,
  x: number,
  y: number,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "overlay") {
    return noCmd(model);
  }
  const { drag } = model.panel;
  if (drag.kind !== "dragging") {
    return noCmd({
      ...model,
      panel: { ...model.panel, guide: { x, y, visible: true } },
    });
  }
  return noCmd({
    ...model,
    panel: {
      ...model.panel,
      guide: { x, y, visible: true },
      drag: { ...drag, rect: computeRect(drag.startX, drag.startY, x, y) },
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
  if (model.panel.kind !== "overlay" || model.panel.drag.kind !== "dragging") {
    return noCmd(model);
  }
  const finalRect = computeRect(model.panel.drag.startX, model.panel.drag.startY, x, y);
  const resetModel: ContentModel = {
    ...model,
    panel: INITIAL_OVERLAY_PANEL,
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
  if (model.panel.kind !== "overlay") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    panel: { ...model.panel, drag: { kind: "idle" } },
  });
}

export function overlayHideGuide(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (
    model.panel.kind !== "overlay" ||
    model.panel.drag.kind === "dragging" ||
    !model.panel.guide.visible
  ) {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    panel: { ...model.panel, guide: { ...model.panel.guide, visible: false } },
  });
}
