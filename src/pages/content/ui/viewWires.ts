import { just, nothing, type ViewWire } from "../../../shared/model";
import type { ClipboardMsg, ClipboardPanelProps } from "../../../widgets/clipboard";
import type { OverlayMsg, SelectionOverlayProps } from "../../../widgets/overlay";
import type { ToastMsg, ToastStackProps } from "../../../widgets/toast";
import type { ContentMsg } from "../model/msg";
import type { ClipboardPanelState, ContentModel, OverlayPanelState } from "../model/state";

export interface OverlayScene {
  readonly model: ContentModel;
  readonly panel: OverlayPanelState;
}

export interface ClipboardScene {
  readonly model: ContentModel;
  readonly panel: ClipboardPanelState;
}

export const overlayWire: ViewWire<OverlayScene, ContentMsg, SelectionOverlayProps, OverlayMsg> = {
  show: ({ model, panel }) => ({
    writingMode: model.writingMode,
    clipCount: model.clips.length,
    panelOpen: panel.panelOpen,
    dragging: panel.drag.kind === "dragging",
    guide: panel.guide,
    rect: panel.drag.kind === "dragging" ? just(panel.drag.rect) : nothing(),
    viewportHeight: model.viewport.height,
  }),
  send: (_scene, own) => ({ kind: "Overlay", msg: own }),
};

export const clipboardWire: ViewWire<
  ClipboardScene,
  ContentMsg,
  ClipboardPanelProps,
  ClipboardMsg
> = {
  show: ({ model, panel }) => ({
    items: model.clips,
    runningJobs: model.runningJobs,
    copySepId: model.copySepId,
    now: model.now,
    visible: true,
    searchQuery: panel.searchQuery,
    cursorId: panel.cursorId,
    selectedIds: panel.selectedIds,
    previewId: panel.previewId,
    removingIds: panel.removingIds,
    copiedId: panel.copiedId,
    batchCopiedChars: panel.batchCopiedChars,
    zoomedThumbnail: panel.zoomedThumbnail,
  }),
  send: (_scene, own) => ({ kind: "Clipboard", msg: own }),
};

export const toastWire: ViewWire<ContentModel, ContentMsg, ToastStackProps, ToastMsg> = {
  show: (model) => ({
    items: model.toasts,
    hidden: model.toastHiddenForCapture || model.panel.kind === "clipboard",
  }),
  send: (_model, own) => ({ kind: "Toast", msg: own }),
};
