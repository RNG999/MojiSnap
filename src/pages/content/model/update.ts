import { fromMaybe, matchKind, noCmd, withCmds, type Transition } from "../../../shared/model";
import {
  clearClipboardBatchCopied,
  clearClipboardCopiedOne,
  commitDeleteClip,
  markClipboardBatchCopied,
  markClipboardCopiedOne,
  reconcileFocusedId,
} from "./clipboard";
import { clockTicked, watchClockOnOpen } from "./clock";
import type { ContentCmd } from "./cmd";
import { updateFromKey } from "./fromKey";
import { updateFromClipboard, updateFromOverlay, updateFromToast } from "./fromViews";
import type { ContentMsg } from "./msg";
import {
  handleCleanPaintReady,
  handleCopyFallbackFinished,
  handleOcrCaptured,
  handleOcrProgress,
  handleOcrRequestFailed,
  handleOcrResponse,
} from "./ocr";
import { closeOverlay } from "./panel";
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

    ClockTicked: ({ now }) => clockTicked(model, now),
    ViewportResized: ({ width, height }) =>
      noCmd(
        model.viewport.width === width && model.viewport.height === height
          ? model
          : { ...model, viewport: { width, height } },
      ),

    ClipboardCopiedOne: ({ id }) => markClipboardCopiedOne(model, id),
    ClipboardClearCopiedOne: ({ id }) => clearClipboardCopiedOne(model, id),
    ClipboardBatchCopied: ({ charCount }) => markClipboardBatchCopied(model, charCount),
    ClipboardClearBatchCopied: () => clearClipboardBatchCopied(model),

    CleanPaintReady: ({ jobId, rect, overlapsToast }) =>
      handleCleanPaintReady(model, jobId, rect, overlapsToast),

    OcrCaptured: ({ jobId }) => handleOcrCaptured(model, jobId),

    OcrProgress: ({ jobId, status, progress }) => handleOcrProgress(model, jobId, status, progress),

    OcrResponseReceived: ({ jobId, response }) => handleOcrResponse(model, jobId, response),

    OcrRequestFailed: ({ jobId, message }) => handleOcrRequestFailed(model, jobId, message),

    CopyFallbackFinished: ({ jobId, ok, charCount }) =>
      handleCopyFallbackFinished(model, jobId, ok, charCount),

    ToastFadeStarted: ({ id }) => fadeToast(model, id),

    ToastRemoved: ({ id }) => removeToast(model, id),

    CloseOverlay: () => closeOverlay(model),

    Key: ({ msg: own }) => updateFromKey(model, own),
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
