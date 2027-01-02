import { fromMaybe, matchKind, noCmd, type Transition } from "../../../shared/model";
import {
  expireSelectedClipsCopiedMark,
  expireClipCopiedMark,
  finishClipRemoval,
  markSelectedClipsCopied,
  markClipCopied,
  reconcileCursorId,
} from "./clipPanel";
import { clockTicked, watchClockOnOpen } from "./clock";
import { dropEditDraftWithoutPreview } from "./clipEdit";
import type { ContentCmd } from "./cmd";
import { updateFromBackground } from "./fromBackground";
import { updateFromKey } from "./fromKey";
import { updateFromClipPanel, updateFromOverlay, updateFromToast } from "./fromViews";
import type { ContentMsg } from "./msg";
import {
  handleRepaintedWithoutExtensionUi,
  handleCopyFallbackFinished,
  handleOcrRequestFailed,
  handleOcrReply,
} from "./ocr";
import { type ContentModel } from "./state";
import { fadeToast, removeToast } from "./toast";

function step(model: ContentModel, msg: ContentMsg): Transition<ContentModel, ContentCmd> {
  return matchKind(msg, {
    StorageHydrated: ({ writingMode, copySepId, clips, runningJobs }) =>
      noCmd({
        ...model,
        writingMode: fromMaybe(writingMode, model.writingMode),
        copySepId: fromMaybe(copySepId, model.copySepId),
        clips: fromMaybe(clips, model.clips),
        runningJobs: fromMaybe(runningJobs, model.runningJobs),
      }),

    ClipsChanged: ({ items }) =>
      noCmd({
        ...model,
        clips: items,
        panel:
          model.panel.kind === "clips"
            ? {
                ...dropEditDraftWithoutPreview(items, model.panel),
                cursorId: reconcileCursorId(items, model.panel.searchQuery, model.panel.cursorId),
              }
            : model.panel,
      }),

    CopySepChanged: ({ copySepId }) => noCmd({ ...model, copySepId }),

    RunningJobsChanged: ({ jobs }) => noCmd({ ...model, runningJobs: jobs }),

    ClipRemovalAnimationFinished: ({ id }) => finishClipRemoval(model, id),

    ClockTicked: ({ now }) => clockTicked(model, now),
    ViewportResized: ({ width, height }) =>
      noCmd(
        model.viewport.width === width && model.viewport.height === height
          ? model
          : { ...model, viewport: { width, height } },
      ),

    ClipCopied: ({ id }) => markClipCopied(model, id),
    ClipCopiedMarkExpired: ({ id }) => expireClipCopiedMark(model, id),
    SelectedClipsCopied: ({ charCount }) => markSelectedClipsCopied(model, charCount),
    SelectedClipsCopiedMarkExpired: () => expireSelectedClipsCopiedMark(model),

    RepaintedWithoutExtensionUi: ({ jobId, rect, overlapsToast }) =>
      handleRepaintedWithoutExtensionUi(model, jobId, rect, overlapsToast),

    OcrReplyReceived: ({ jobId, response }) => handleOcrReply(model, jobId, response),

    OcrRequestFailed: ({ jobId, message }) => handleOcrRequestFailed(model, jobId, message),

    CopyFallbackFinished: ({ jobId, ok, charCount }) =>
      handleCopyFallbackFinished(model, jobId, ok, charCount),

    ToastFadeStarted: ({ id }) => fadeToast(model, id),

    ToastRemoved: ({ id }) => removeToast(model, id),

    Background: ({ msg: own }) => updateFromBackground(model, own),
    Key: ({ msg: own }) => updateFromKey(model, own),
    Overlay: ({ msg: own }) => updateFromOverlay(model, own),
    ClipPanel: ({ msg: own }) => updateFromClipPanel(model, own),
    Toast: ({ msg: own }) => updateFromToast(model, own),
  });
}

export function updateContent(
  model: ContentModel,
  msg: ContentMsg,
): Transition<ContentModel, ContentCmd> {
  return watchClockOnOpen(model, step(model, msg));
}
