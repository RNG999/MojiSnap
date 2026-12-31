import { fromMaybe, matchKind, noCmd, withCmds, type Transition } from "../../../shared/model";
import {
  activateFocusedClip,
  batchCopyClipboard,
  blurClipboardSearch,
  clearClipboardBatchCopied,
  clearClipboardCopiedOne,
  clearClipboardSearch,
  closeClipboardPreview,
  closeClipboardZoom,
  commitDeleteClip,
  confirmClipboardSearch,
  focusClipboardSearch,
  markClipboardBatchCopied,
  markClipboardCopiedOne,
  moveClipboardFocus,
  reconcileFocusedId,
} from "./clipboard";
import { clockTicked, watchClockOnOpen } from "./clock";
import type { ContentCmd } from "./cmd";
import { updateFromClipboard, updateFromOverlay, updateFromToast } from "./fromViews";
import type { ContentMsg } from "./msg";
import {
  handleCancelLatestActiveJob,
  handleCleanPaintReady,
  handleCopyFallbackFinished,
  handleOcrCaptured,
  handleOcrProgress,
  handleOcrRequestFailed,
  handleOcrResponse,
} from "./ocr";
import { toggleOverlayPanel } from "./overlay";
import { changeDir, closeClipboard, closeOverlay, openClipboard, openOverlay } from "./panel";
import {
  CLOSED_PANEL,
  INITIAL_CLIPBOARD_PANEL,
  INITIAL_OVERLAY_PANEL,
  type ContentModel,
} from "./state";
import { fadeToast, removeToast } from "./toast";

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

    ToggleClipboard: () =>
      noCmd({
        ...model,
        panel: model.panel.kind === "clipboard" ? CLOSED_PANEL : INITIAL_CLIPBOARD_PANEL,
      }),

    DeleteClipCommitted: ({ id }) => commitDeleteClip(model, id),

    OverlayTogglePanel: () => toggleOverlayPanel(model),
    ClockTicked: ({ now }) => clockTicked(model, now),
    ViewportResized: ({ width, height }) =>
      noCmd(
        model.viewport.width === width && model.viewport.height === height
          ? model
          : { ...model, viewport: { width, height } },
      ),

    ClipboardClearSearch: () => clearClipboardSearch(model),
    ClipboardFocusSearch: () => focusClipboardSearch(model),
    ClipboardBlurSearch: () => blurClipboardSearch(model),
    ClipboardConfirmSearch: () => confirmClipboardSearch(model),
    ClipboardMoveFocus: ({ delta }) => moveClipboardFocus(model, delta),
    ClipboardActivateFocused: ({ mode }) => activateFocusedClip(model, mode),
    ClipboardClosePreview: () => closeClipboardPreview(model),
    ClipboardCopiedOne: ({ id }) => markClipboardCopiedOne(model, id),
    ClipboardClearCopiedOne: ({ id }) => clearClipboardCopiedOne(model, id),
    ClipboardBatchCopy: () => batchCopyClipboard(model),
    ClipboardBatchCopied: ({ charCount }) => markClipboardBatchCopied(model, charCount),
    ClipboardClearBatchCopied: () => clearClipboardBatchCopied(model),
    ClipboardCloseZoom: () => closeClipboardZoom(model),

    CleanPaintReady: ({ jobId, rect, overlapsToast }) =>
      handleCleanPaintReady(model, jobId, rect, overlapsToast),

    OcrCaptured: ({ jobId }) => handleOcrCaptured(model, jobId),

    OcrProgress: ({ jobId, status, progress }) => handleOcrProgress(model, jobId, status, progress),

    OcrResponseReceived: ({ jobId, response }) => handleOcrResponse(model, jobId, response),

    OcrRequestFailed: ({ jobId, message }) => handleOcrRequestFailed(model, jobId, message),

    CopyFallbackFinished: ({ jobId, ok, charCount }) =>
      handleCopyFallbackFinished(model, jobId, ok, charCount),

    CancelLatestActiveJob: () => handleCancelLatestActiveJob(model),

    ToastFadeStarted: ({ id }) => fadeToast(model, id),

    ToastRemoved: ({ id }) => removeToast(model, id),

    OpenOverlay: () => openOverlay(model),
    CloseOverlay: () => closeOverlay(model),
    OpenClipboard: () => openClipboard(model),
    CloseClipboard: () => closeClipboard(model),
    ChangeDir: ({ dir }) => changeDir(model, dir),

    Overlay: ({ msg: own }) => updateFromOverlay(model, own),
    Clipboard: ({ msg: own }) => updateFromClipboard(model, own),
    Toast: ({ msg: own }) => updateFromToast(model, own),
  });
}

export function updateContent(
  model: ContentModel,
  msg: ContentMsg,
): Transition<ContentModel, ContentCmd> {
  return watchClockOnOpen(model, step(model, msg));
}
