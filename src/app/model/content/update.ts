import {
  COPY_SEP_STORAGE_KEY,
  CLIP_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../../shared/config";
import { fromMaybe, matchKind, noCmd, withCmds, type Transition } from "../../../shared/model";
import {
  batchCopyClipboard,
  clearClipboardBatchCopied,
  clearClipboardCopiedOne,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  commitDeleteClip,
  copyClipboardOne,
  markClipboardBatchCopied,
  markClipboardCopiedOne,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
  zoomClipboardImage,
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
  handleSelectRect,
} from "./ocr";
import {
  overlayHideGuide,
  overlayPointerCancel,
  overlayPointerDown,
  overlayPointerMove,
  overlayPointerUp,
  toggleOverlayPanel,
} from "./overlay";
import { INITIAL_CLIPBOARD_UI, INITIAL_OVERLAY_UI, type ContentModel } from "./state";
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
      const willOpen = model.panel !== "overlay";
      return withCmds(
        {
          ...model,
          panel: willOpen ? "overlay" : "closed",
          overlay: INITIAL_OVERLAY_UI,
          clipboard: INITIAL_CLIPBOARD_UI,
        },
        willOpen ? [{ kind: "SendRuntimeMessage", message: { type: "ocr:warm" } }] : [],
      );
    },

    OpenOverlay: () =>
      withCmds(
        {
          ...model,
          panel: "overlay",
          overlay: INITIAL_OVERLAY_UI,
          clipboard: INITIAL_CLIPBOARD_UI,
        },
        [{ kind: "SendRuntimeMessage", message: { type: "ocr:warm" } }],
      ),

    CloseOverlay: () =>
      noCmd(
        model.panel === "overlay"
          ? { ...model, panel: "closed", overlay: INITIAL_OVERLAY_UI }
          : model,
      ),

    ToggleClipboard: () =>
      noCmd({
        ...model,
        panel: model.panel === "clipboard" ? "closed" : "clipboard",
        overlay: INITIAL_OVERLAY_UI,
        clipboard: INITIAL_CLIPBOARD_UI,
      }),

    OpenClipboard: () =>
      noCmd({
        ...model,
        panel: "clipboard",
        overlay: INITIAL_OVERLAY_UI,
        clipboard: INITIAL_CLIPBOARD_UI,
      }),

    CloseClipboard: () =>
      noCmd(
        model.panel === "clipboard"
          ? { ...model, panel: "closed", clipboard: INITIAL_CLIPBOARD_UI }
          : model,
      ),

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
      withCmds({ ...model, clips: [], clipboard: INITIAL_CLIPBOARD_UI }, [
        { kind: "WriteLocalStorage", items: { [CLIP_STORAGE_KEY]: [] } },
      ]),

    OverlayTogglePanel: () => toggleOverlayPanel(model),
    OverlayPointerDown: ({ x, y }) => overlayPointerDown(model, x, y),
    OverlayPointerMove: ({ x, y }) => overlayPointerMove(model, x, y),
    OverlayPointerUp: ({ x, y, viewportWidth, viewportHeight }) =>
      overlayPointerUp(model, x, y, viewportWidth, viewportHeight),
    OverlayPointerCancel: () => overlayPointerCancel(model),
    OverlayHideGuide: () => overlayHideGuide(model),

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
    ClipboardZoom: ({ src }) => zoomClipboardImage(model, src),
    ClipboardCloseZoom: () => closeClipboardZoom(model),

    SelectRect: ({ rect, overlapsToast }) => handleSelectRect(model, rect, overlapsToast),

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
