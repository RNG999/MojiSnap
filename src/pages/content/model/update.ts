import { COPY_SEP_STORAGE_KEY, SETTINGS_STORAGE_KEY } from "../../../shared/config";
import { fromMaybe, matchKind, noCmd, withCmds, type Transition } from "../../../shared/model";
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
  confirmClipboardSearch,
  copyClipboardOne,
  focusClipboardItem,
  focusClipboardSearch,
  markClipboardBatchCopied,
  markClipboardCopiedOne,
  moveClipboardFocus,
  reconcileFocusedId,
  setClipboardSearch,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
  zoomClipboardThumbnail,
} from "./clipboard";
import { clockTicked, watchClockOnOpen } from "./clock";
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

function step(model: ContentModel, msg: ContentMsg): Transition<ContentModel, ContentCmd> {
  return matchKind(msg, {
    StorageHydrated: ({ dir, copySepId, clips, runningJobs }) =>
      noCmd({
        ...model,
        dir: fromMaybe(model.dir, dir),
        copySepId: fromMaybe(model.copySepId, copySepId),
        clips: fromMaybe(model.clips, clips),
        runningJobs: fromMaybe(model.runningJobs, runningJobs),
      }),

    ClipsChanged: ({ items }) =>
      noCmd({
        ...model,
        clips: items,
        panel:
          model.panel.kind === "clipboard"
            ? {
                ...model.panel,
                focusedId: reconcileFocusedId(
                  items,
                  model.panel.searchQuery,
                  model.panel.focusedId,
                ),
              }
            : model.panel,
      }),

    CopySepChanged: ({ copySepId }) => noCmd({ ...model, copySepId }),

    RunningJobsChanged: ({ jobs }) => noCmd({ ...model, runningJobs: jobs }),

    ToggleOverlay: () => {
      const willOpen = model.panel.kind !== "overlay";
      return withCmds(
        {
          ...model,
          panel: willOpen ? INITIAL_OVERLAY_PANEL : CLOSED_PANEL,
        },
        willOpen ? [{ kind: "SendRuntimeMessage", message: { kind: "ocr:warm" } }] : [],
      );
    },

    OpenOverlay: () =>
      withCmds(
        {
          ...model,
          panel: INITIAL_OVERLAY_PANEL,
        },
        [{ kind: "SendRuntimeMessage", message: { kind: "ocr:warm" } }],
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
        [{ kind: "SendRuntimeMessage", message: { kind: "clips:clear" } }],
      ),

    OverlayTogglePanel: () => toggleOverlayPanel(model),
    OverlayPointerDown: ({ x, y }) => overlayPointerDown(model, x, y),
    OverlayPointerMove: ({ x, y }) => overlayPointerMove(model, x, y),
    OverlayPointerUp: ({ x, y }) => overlayPointerUp(model, x, y),
    ClockTicked: ({ now }) => clockTicked(model, now),
    ViewportResized: ({ width, height }) =>
      noCmd(
        model.viewport.width === width && model.viewport.height === height
          ? model
          : { ...model, viewport: { width, height } },
      ),
    OverlayPointerCancel: () => overlayPointerCancel(model),
    OverlayHideGuide: () => overlayHideGuide(model),

    ClipboardSearchChanged: ({ query }) => setClipboardSearch(model, query),
    ClipboardClearSearch: () => clearClipboardSearch(model),
    ClipboardFocusSearch: () => focusClipboardSearch(model),
    ClipboardBlurSearch: () => blurClipboardSearch(model),
    ClipboardConfirmSearch: () => confirmClipboardSearch(model),
    ClipboardFocusItem: ({ id }) => focusClipboardItem(model, id),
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

export function updateContent(
  model: ContentModel,
  msg: ContentMsg,
): Transition<ContentModel, ContentCmd> {
  return watchClockOnOpen(model, step(model, msg));
}
