import { just, maybe, nothing, type ViewWire } from "../../../shared/model";
import type { ClipPanelMsg, ClipPanelProps } from "../../../widgets/clips";
import type { OverlayMsg, SelectionOverlayProps } from "../../../widgets/overlay";
import type { ToastMsg, ToastStackProps } from "../../../widgets/toast";
import type { ContentMsg } from "../model/msg";
import type { ClipPanelState, ContentModel, OverlayPanelState } from "../model/state";

export interface OverlayScene {
  readonly model: ContentModel;
  readonly panel: OverlayPanelState;
}

export interface ClipPanelScene {
  readonly model: ContentModel;
  readonly panel: ClipPanelState;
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

export const clipPanelWire: ViewWire<ClipPanelScene, ContentMsg, ClipPanelProps, ClipPanelMsg> = {
  show: ({ model, panel }) => ({
    items: model.clips,
    runningJobs: model.runningJobs,
    copySepId: model.copySepId,
    now: model.now,
    visible: true,
    searchQuery: panel.searchQuery,
    cursorId: panel.cursorId,
    selectedIds: panel.selectedIds,
    previewId: maybe(panel.preview, nothing(), (preview) => just(preview.id)),
    editDraft: maybe(panel.preview, nothing(), (preview) => preview.draft),
    removingIds: panel.removingIds,
    copiedId: panel.copiedId,
    batchCopiedChars: panel.batchCopiedChars,
    zoomedThumbnail: panel.zoomedThumbnail,
  }),
  send: (_scene, own) => ({ kind: "ClipPanel", msg: own }),
};

export const toastWire: ViewWire<ContentModel, ContentMsg, ToastStackProps, ToastMsg> = {
  show: (model) => ({
    items: model.toasts,
    hidden: model.toastHiddenForCapture || model.panel.kind === "clips",
  }),
  send: (_model, own) => ({ kind: "Toast", msg: own }),
};
