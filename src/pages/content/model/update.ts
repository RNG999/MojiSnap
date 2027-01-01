import { fromMaybe, matchKind, noCmd, type Transition } from "../../../shared/model";
import {
  expireSelectedClipsCopied,
  expireClipCopied,
  commitDeleteClip,
  markSelectedClipsCopied,
  markClipCopied,
  reconcileFocusedId,
} from "./clipboard";
import { clockTicked, watchClockOnOpen } from "./clock";
import type { ContentCmd } from "./cmd";
import { updateFromBackground } from "./fromBackground";
import { updateFromKey } from "./fromKey";
import { updateFromClipboard, updateFromOverlay, updateFromToast } from "./fromViews";
import type { ContentMsg } from "./msg";
import {
  handleCleanPaintReady,
  handleCopyFallbackFinished,
  handleOcrRequestFailed,
  handleOcrResponse,
} from "./ocr";
import { type ContentModel } from "./state";
import { fadeToast, removeToast } from "./toast";

function step(model: ContentModel, msg: ContentMsg): Transition<ContentModel, ContentCmd> {
  return matchKind(msg, {
    StorageHydrated: ({ dir, copySepId, clips, runningJobs }) =>
      noCmd({
        ...model,
        dir: fromMaybe(dir, model.dir),
        copySepId: fromMaybe(copySepId, model.copySepId),
        clips: fromMaybe(clips, model.clips),
        runningJobs: fromMaybe(runningJobs, model.runningJobs),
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

    DeleteClipCommitted: ({ id }) => commitDeleteClip(model, id),

    ClockTicked: ({ now }) => clockTicked(model, now),
    ViewportResized: ({ width, height }) =>
      noCmd(
        model.viewport.width === width && model.viewport.height === height
          ? model
          : { ...model, viewport: { width, height } },
      ),

    ClipCopied: ({ id }) => markClipCopied(model, id),
    ClipCopiedExpired: ({ id }) => expireClipCopied(model, id),
    SelectedClipsCopied: ({ charCount }) => markSelectedClipsCopied(model, charCount),
    SelectedClipsCopiedExpired: () => expireSelectedClipsCopied(model),

    CleanPaintReady: ({ jobId, rect, overlapsToast }) =>
      handleCleanPaintReady(model, jobId, rect, overlapsToast),

    OcrResponseReceived: ({ jobId, response }) => handleOcrResponse(model, jobId, response),

    OcrRequestFailed: ({ jobId, message }) => handleOcrRequestFailed(model, jobId, message),

    CopyFallbackFinished: ({ jobId, ok, charCount }) =>
      handleCopyFallbackFinished(model, jobId, ok, charCount),

    ToastFadeStarted: ({ id }) => fadeToast(model, id),

    ToastRemoved: ({ id }) => removeToast(model, id),

    Background: ({ msg: own }) => updateFromBackground(model, own),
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
