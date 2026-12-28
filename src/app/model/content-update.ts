import {
  HISTORY_STORAGE_KEY,
  JOIN_SEP_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../shared/config";
import { matchKind, noCmd, withCmds, type Transition } from "../../shared/model";
import type { ContentCmd } from "./content-cmd";
import type { ContentMsg } from "./content-msg";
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
} from "./content-ocr";
import type { ContentModel } from "./content-state";
import { clickOkToast, fadeToast, removeToast } from "./content-toast";

export function updateContent(
  model: ContentModel,
  msg: ContentMsg,
): Transition<ContentModel, ContentCmd> {
  return matchKind(msg, {
    StorageHydrated: ({ dir, joinSepId, historyItems, runningJobs }) =>
      noCmd({
        ...model,
        dir: dir ?? model.dir,
        joinSepId: joinSepId ?? model.joinSepId,
        historyItems: historyItems ?? model.historyItems,
        runningJobs: runningJobs ?? model.runningJobs,
      }),

    HistoryChanged: ({ items }) => noCmd({ ...model, historyItems: items }),

    JoinSepChanged: ({ joinSepId }) => noCmd({ ...model, joinSepId }),

    RunningJobsChanged: ({ jobs }) => noCmd({ ...model, runningJobs: jobs }),

    ToggleOverlay: () => {
      const willOpen = model.panel !== "overlay";
      return withCmds(
        { ...model, panel: willOpen ? "overlay" : "closed" },
        willOpen ? [{ kind: "SendRuntimeMessage", message: { type: "ocr:warm" } }] : [],
      );
    },

    OpenOverlay: () =>
      withCmds({ ...model, panel: "overlay" }, [
        { kind: "SendRuntimeMessage", message: { type: "ocr:warm" } },
      ]),

    CloseOverlay: () => noCmd(model.panel === "overlay" ? { ...model, panel: "closed" } : model),

    ToggleClipboard: () =>
      noCmd({ ...model, panel: model.panel === "clipboard" ? "closed" : "clipboard" }),

    OpenClipboard: () => noCmd({ ...model, panel: "clipboard" }),

    CloseClipboard: () =>
      noCmd(model.panel === "clipboard" ? { ...model, panel: "closed" } : model),

    ChangeDir: ({ dir }) =>
      withCmds({ ...model, dir }, [
        { kind: "WriteLocalStorage", items: { [SETTINGS_STORAGE_KEY]: { dir } } },
      ]),

    ChangeJoinSep: ({ joinSepId }) =>
      withCmds({ ...model, joinSepId }, [
        { kind: "WriteLocalStorage", items: { [JOIN_SEP_STORAGE_KEY]: joinSepId } },
      ]),

    DeleteHistoryItem: ({ id }) => {
      const nextItems = model.historyItems.filter((item) => item.id !== id);
      return withCmds({ ...model, historyItems: nextItems }, [
        { kind: "WriteLocalStorage", items: { [HISTORY_STORAGE_KEY]: nextItems } },
      ]);
    },

    ClearHistory: () =>
      withCmds({ ...model, historyItems: [] }, [
        { kind: "WriteLocalStorage", items: { [HISTORY_STORAGE_KEY]: [] } },
      ]),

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
