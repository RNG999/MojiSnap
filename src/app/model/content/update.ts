import { DIR_MODES } from "../../../entities/ocr";
import { COPY_SEP_STORAGE_KEY, SETTINGS_STORAGE_KEY } from "../../../shared/config";
import {
  fromMaybe,
  just,
  matchKind,
  maybe,
  noCmd,
  nothing,
  withCmds,
  type Maybe,
  type Transition,
} from "../../../shared/model";
import {
  activateFocusedClip,
  batchCopyClipboard,
  blurClipboardSearch,
  clearClipboardBatchCopied,
  clearClipboardCopiedOne,
  clearClipboardSearch,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  commitDeleteClip,
  copyClipboardOne,
  focusClipboardSearch,
  markClipboardBatchCopied,
  markClipboardCopiedOne,
  moveClipboardFocus,
  setClipboardSearch,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
  zoomClipboardThumbnail,
} from "./clipboard";
import type { ContentCmd } from "./cmd";
import type { ContentMsg } from "./msg";
import {
  handleCancelJob,
  handleCancelLatestActiveJob,
  handleCleanPaintReady,
  handleCopyFallbackFinished,
  handleOcrCaptured,
  handleOcrProgress,
  handleOcrRequestFailed,
  handleOcrResponse,
} from "./ocr";
import {
  overlayHideGuide,
  overlayPointerCancel,
  overlayPointerDown,
  overlayPointerMove,
  overlayPointerUp,
  toggleOverlayPanel,
} from "./overlay";
import {
  CLOSED_PANEL,
  INITIAL_CLIPBOARD_PANEL,
  INITIAL_OVERLAY_PANEL,
  type ContentModel,
} from "./state";
import { clickOkToast, fadeToast, removeToast } from "./toast";

export function updateContent(
  model: ContentModel,
  msg: ContentMsg,
): Transition<ContentModel, ContentCmd> {
  return matchKind(msg, {
    StorageHydrated: ({ dir, copySepId, clips, runningJobs }) =>
      noCmd({
        ...model,
        dir: fromMaybe(model.dir, dir),
        copySepId: fromMaybe(model.copySepId, copySepId),
        clips: fromMaybe(model.clips, clips),
        runningJobs: fromMaybe(model.runningJobs, runningJobs),
      }),

    ClipsChanged: ({ items }) => noCmd({ ...model, clips: items }),

    CopySepChanged: ({ copySepId }) => noCmd({ ...model, copySepId }),

    RunningJobsChanged: ({ jobs }) => noCmd({ ...model, runningJobs: jobs }),

    ToggleOverlay: () => {
      const willOpen = model.panel.kind !== "overlay";
      return withCmds(
        {
          ...model,
          panel: willOpen ? INITIAL_OVERLAY_PANEL : CLOSED_PANEL,
        },
        willOpen ? [{ kind: "SendRuntimeMessage", message: { type: "ocr:warm" } }] : [],
      );
    },

    OpenOverlay: () =>
      withCmds(
        {
          ...model,
          panel: INITIAL_OVERLAY_PANEL,
        },
        [{ kind: "SendRuntimeMessage", message: { type: "ocr:warm" } }],
      ),

    CloseOverlay: () =>
      noCmd(model.panel.kind === "overlay" ? { ...model, panel: CLOSED_PANEL } : model),

    ToggleClipboard: () =>
      noCmd({
        ...model,
        panel: model.panel.kind === "clipboard" ? CLOSED_PANEL : INITIAL_CLIPBOARD_PANEL,
      }),

    OpenClipboard: () =>
      noCmd({
        ...model,
        panel: INITIAL_CLIPBOARD_PANEL,
      }),

    CloseClipboard: () =>
      noCmd(model.panel.kind === "clipboard" ? { ...model, panel: CLOSED_PANEL } : model),

    ChangeDir: ({ dir }) =>
      withCmds({ ...model, dir }, [
        { kind: "WriteLocalStorage", items: { [SETTINGS_STORAGE_KEY]: { dir } } },
      ]),

    ChangeCopySep: ({ copySepId }) =>
      withCmds({ ...model, copySepId }, [
        { kind: "WriteLocalStorage", items: { [COPY_SEP_STORAGE_KEY]: copySepId } },
      ]),

    DeleteClip: ({ id }) => startDeleteClip(model, id),

    DeleteClipCommitted: ({ id }) => commitDeleteClip(model, id),

    ClearClips: () =>
      withCmds(
        {
          ...model,
          clips: [],
          panel: model.panel.kind === "clipboard" ? INITIAL_CLIPBOARD_PANEL : model.panel,
        },
        [{ kind: "SendRuntimeMessage", message: { type: "clips:clear" } }],
      ),

    OverlayTogglePanel: () => toggleOverlayPanel(model),
    OverlayPointerDown: ({ x, y }) => overlayPointerDown(model, x, y),
    OverlayPointerMove: ({ x, y }) => overlayPointerMove(model, x, y),
    OverlayPointerUp: ({ x, y, viewportWidth, viewportHeight }) =>
      overlayPointerUp(model, x, y, viewportWidth, viewportHeight),
    OverlayPointerCancel: () => overlayPointerCancel(model),
    OverlayHideGuide: () => overlayHideGuide(model),

    ClipboardSearchChanged: ({ query }) => setClipboardSearch(model, query),
    ClipboardClearSearch: () => clearClipboardSearch(model),
    ClipboardFocusSearch: () => focusClipboardSearch(model),
    ClipboardBlurSearch: () => blurClipboardSearch(model),
    ClipboardMoveFocus: ({ delta }) => moveClipboardFocus(model, delta),
    ClipboardActivateFocused: ({ mode }) => activateFocusedClip(model, mode),
    ClipboardToggleSelect: ({ id }) => toggleClipboardSelect(model, id),
    ClipboardClearSelection: () => clearClipboardSelection(model),
    ClipboardTogglePreview: ({ id }) => toggleClipboardPreview(model, id),
    ClipboardClosePreview: () => closeClipboardPreview(model),
    ClipboardCopyOne: ({ item }) => copyClipboardOne(model, item),
    ClipboardCopiedOne: ({ id }) => markClipboardCopiedOne(model, id),
    ClipboardClearCopiedOne: ({ id }) => clearClipboardCopiedOne(model, id),
    ClipboardBatchCopy: () => batchCopyClipboard(model),
    ClipboardBatchCopied: ({ charCount }) => markClipboardBatchCopied(model, charCount),
    ClipboardClearBatchCopied: () => clearClipboardBatchCopied(model),
    ClipboardZoom: ({ src }) => zoomClipboardThumbnail(model, src),
    ClipboardCloseZoom: () => closeClipboardZoom(model),

    CleanPaintReady: ({ jobId, rect, overlapsToast }) =>
      handleCleanPaintReady(model, jobId, rect, overlapsToast),

    OcrCaptured: ({ jobId }) => handleOcrCaptured(model, jobId),

    OcrProgress: ({ jobId, status, progress }) => handleOcrProgress(model, jobId, status, progress),

    OcrResponseReceived: ({ jobId, response }) => handleOcrResponse(model, jobId, response),

    OcrRequestFailed: ({ jobId, message }) => handleOcrRequestFailed(model, jobId, message),

    CopyFallbackFinished: ({ jobId, ok, charCount }) =>
      handleCopyFallbackFinished(model, jobId, ok, charCount),

    CancelJob: ({ jobId }) => handleCancelJob(model, jobId),

    CancelLatestActiveJob: () => handleCancelLatestActiveJob(model),

    ToastFadeStarted: ({ id }) => fadeToast(model, id),

    ToastRemoved: ({ id }) => removeToast(model, id),

    ClickOkToast: ({ id }) => clickOkToast(model, id),
  });
}

function resolveOverlayKey(
  key: string,
  hasModifier: boolean,
  panel: Extract<ContentModel["panel"], { readonly kind: "overlay" }>,
  dir: ContentModel["dir"],
): Maybe<ContentMsg> {
  if (key === "Escape") {
    return just(panel.panelOpen ? { kind: "OverlayTogglePanel" } : { kind: "CloseOverlay" });
  }
  if (panel.drag.kind === "dragging" || hasModifier) {
    return nothing();
  }
  const lower = key.toLowerCase();
  if (lower === "v") {
    const idx = DIR_MODES.findIndex((m) => m.id === dir);
    const nextDir = DIR_MODES[(idx + 1) % DIR_MODES.length]?.id ?? "auto";
    return just({ kind: "ChangeDir", dir: nextDir });
  }
  if (lower === "c") {
    return just({ kind: "OpenClipboard" });
  }
  return nothing();
}

function resolveClipboardEscapeFallback(
  searchQuery: string,
  isEditing: boolean,
): Maybe<ContentMsg> {
  if (searchQuery.length > 0) {
    return just({ kind: "ClipboardClearSearch" });
  }
  return just(isEditing ? { kind: "ClipboardBlurSearch" } : { kind: "CloseClipboard" });
}

function resolveClipboardNavKey(
  key: string,
  panel: Extract<ContentModel["panel"], { readonly kind: "clipboard" }>,
): Maybe<ContentMsg> {
  if (key === "ArrowDown") {
    return just({ kind: "ClipboardMoveFocus", delta: 1 });
  }
  if (key === "ArrowUp") {
    return just({ kind: "ClipboardMoveFocus", delta: -1 });
  }
  if (key === "Enter") {
    if (panel.selectedIds.length > 0) {
      return just({ kind: "ClipboardBatchCopy" });
    }
    return panel.focusedId.kind === "just"
      ? just({ kind: "ClipboardActivateFocused", mode: "copy" })
      : nothing();
  }
  return nothing();
}

function resolveClipboardKey(
  key: string,
  hasModifier: boolean,
  panel: Extract<ContentModel["panel"], { readonly kind: "clipboard" }>,
  isEditing: boolean,
  hasSearchInput: boolean,
): Maybe<ContentMsg> {
  if (key === "Escape") {
    const closeOrClearSearch = resolveClipboardEscapeFallback(panel.searchQuery, isEditing);
    return maybe<string, Maybe<ContentMsg>>(
      maybe<string, Maybe<ContentMsg>>(
        closeOrClearSearch,
        () => just({ kind: "ClipboardClosePreview" }),
        panel.previewId,
      ),
      () => just({ kind: "ClipboardCloseZoom" }),
      panel.zoomedThumbnail,
    );
  }
  if (panel.zoomedThumbnail.kind !== "nothing" || hasModifier) {
    return nothing();
  }
  const nav = resolveClipboardNavKey(key, panel);
  if (nav.kind === "just" || isEditing) {
    return nav;
  }
  if (key === " " && panel.focusedId.kind === "just") {
    return just({ kind: "ClipboardActivateFocused", mode: "select" });
  }
  const lower = key.toLowerCase();
  if (lower === "p" && panel.focusedId.kind === "just") {
    return just({ kind: "ClipboardActivateFocused", mode: "preview" });
  }
  if (lower === "s") {
    return just({ kind: "OpenOverlay" });
  }
  if (key === "/" && hasSearchInput) {
    return just({ kind: "ClipboardFocusSearch" });
  }
  return nothing();
}

export function resolveKeydownMsg(
  model: ContentModel,
  key: string,
  hasModifier: boolean,
  isEditing = false,
): Maybe<ContentMsg> {
  return matchKind(model.panel, {
    overlay: (panel) => resolveOverlayKey(key, hasModifier, panel, model.dir),
    clipboard: (panel) =>
      resolveClipboardKey(
        key,
        hasModifier,
        panel,
        isEditing,
        model.clips.length > 0 || panel.searchQuery.length > 0,
      ),
    closed: () =>
      key === "Escape" && Object.values(model.activeJobs).some((j) => !j.cancelled)
        ? just({ kind: "CancelLatestActiveJob" })
        : nothing(),
  });
}
