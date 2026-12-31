import { asJobId, just, matchKind, nothing, type ViewWire } from "../../../shared/model";
import type { ClipboardMsg, ClipboardPanelProps } from "../../../widgets/clipboard";
import type { OverlayMsg, SelectionOverlayProps } from "../../../widgets/overlay";
import type { ToastMsg, ToastStackProps } from "../../../widgets/toast";
import type { ContentMsg } from "../model/msg";
import type { ClipboardPanelState, ContentModel, OverlayPanelState } from "../model/state";

export interface OverlayScene {
  readonly model: ContentModel;
  readonly panel: OverlayPanelState;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
}

export interface ClipboardScene {
  readonly model: ContentModel;
  readonly panel: ClipboardPanelState;
  readonly now: number;
}

export const overlayWire: ViewWire<OverlayScene, ContentMsg, SelectionOverlayProps, OverlayMsg> = {
  show: ({ model, panel, viewportHeight }) => ({
    dir: model.dir,
    clipCount: model.clips.length,
    panelOpen: panel.panelOpen,
    dragging: panel.drag.kind === "dragging",
    guide: panel.guide,
    rect: panel.drag.kind === "dragging" ? just(panel.drag.rect) : nothing(),
    viewportHeight,
  }),
  send: ({ viewportWidth, viewportHeight }, own) =>
    matchKind<OverlayMsg, ContentMsg>(own, {
      ChangeDir: ({ dir }) => ({ kind: "ChangeDir", dir }),
      TogglePanel: () => ({ kind: "OverlayTogglePanel" }),
      PointerDown: ({ x, y }) => ({ kind: "OverlayPointerDown", x, y }),
      PointerMove: ({ x, y }) => ({ kind: "OverlayPointerMove", x, y }),
      PointerUp: ({ x, y }) => ({ kind: "OverlayPointerUp", x, y, viewportWidth, viewportHeight }),
      PointerCancel: () => ({ kind: "OverlayPointerCancel" }),
      HideGuide: () => ({ kind: "OverlayHideGuide" }),
      OpenClipboard: () => ({ kind: "OpenClipboard" }),
      Close: () => ({ kind: "CloseOverlay" }),
    }),
};

export const clipboardWire: ViewWire<
  ClipboardScene,
  ContentMsg,
  ClipboardPanelProps,
  ClipboardMsg
> = {
  show: ({ model, panel, now }) => ({
    items: model.clips,
    runningJobs: model.runningJobs,
    copySepId: model.copySepId,
    now,
    visible: true,
    searchQuery: panel.searchQuery,
    focusedId: panel.focusedId,
    selectedIds: panel.selectedIds,
    previewId: panel.previewId,
    removingIds: panel.removingIds,
    copiedId: panel.copiedId,
    batchCopiedChars: panel.batchCopiedChars,
    zoomedThumbnail: panel.zoomedThumbnail,
  }),
  send: (_scene, own) =>
    matchKind<ClipboardMsg, ContentMsg>(own, {
      ChangeSearch: ({ query }) => ({ kind: "ClipboardSearchChanged", query }),
      ClearSearch: () => ({ kind: "ClipboardClearSearch" }),
      ChangeCopySep: ({ copySepId }) => ({ kind: "ChangeCopySep", copySepId }),
      CancelJob: ({ jobId }) => ({ kind: "CancelJob", jobId }),
      DeleteItem: ({ id }) => ({ kind: "DeleteClip", id }),
      ClearAll: () => ({ kind: "ClearClips" }),
      StartOcr: () => ({ kind: "OpenOverlay" }),
      Close: () => ({ kind: "CloseClipboard" }),
      ToggleSelect: ({ id }) => ({ kind: "ClipboardToggleSelect", id }),
      ClearSelection: () => ({ kind: "ClipboardClearSelection" }),
      FocusItem: ({ id }) => ({ kind: "ClipboardFocusItem", id }),
      TogglePreview: ({ id }) => ({ kind: "ClipboardTogglePreview", id }),
      ClosePreview: () => ({ kind: "ClipboardClosePreview" }),
      CopyOne: ({ item }) => ({ kind: "ClipboardCopyOne", item }),
      BatchCopy: () => ({ kind: "ClipboardBatchCopy" }),
      Zoom: ({ src }) => ({ kind: "ClipboardZoom", src }),
      CloseZoom: () => ({ kind: "ClipboardCloseZoom" }),
    }),
};

export const toastWire: ViewWire<ContentModel, ContentMsg, ToastStackProps, ToastMsg> = {
  show: (model) => ({
    items: model.toasts,
    hidden: model.toastHiddenForCapture || model.panel.kind === "clipboard",
  }),
  send: (_model, own) =>
    matchKind<ToastMsg, ContentMsg>(own, {
      Cancel: ({ id }) => ({ kind: "CancelJob", jobId: asJobId(id) }),
      ClickOk: ({ id }) => ({ kind: "ClickOkToast", id }),
    }),
};
