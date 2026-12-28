import { isJoinSepId, type HistoryItem } from "../../../entities/clip";
import { isDirMode, type OcrResultResponse, type RunningJob } from "../../../entities/ocr";
import {
  isContextInvalidatedError,
  safeSendRuntimeMessage,
  safeStorageLocalGet,
  safeStorageLocalSet,
  safeStorageSessionGet,
} from "../../../shared/api";
import {
  HISTORY_STORAGE_KEY,
  JOIN_SEP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../../shared/config";
import { copyText } from "../../../shared/lib/clipboard";
import { createId } from "../../../shared/lib/id";
import {
  fromMaybe,
  fromUndefined,
  just,
  nothing,
  toSafeImageDataUrl,
  type CmdInterpreter,
} from "../../../shared/model";
import type { ContentCmd } from "../../model/content/cmd";
import type { ContentMsg } from "../../model/content/msg";
import type { RuntimeMessage } from "../../model/messages";
import { hideReaderOverlays, restoreReaderOverlays } from "./reader";

interface ToastTimerEntry {
  fadeTimer?: ReturnType<typeof setTimeout>;
  removeTimer?: ReturnType<typeof setTimeout>;
}

function waitUntilCleanPaint(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (): void => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(fallbackTimer);
      resolve();
    };
    const fallbackTimer = setTimeout(finish, 80);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(finish, 16)));
  });
}

export function createContentInterpreter(): CmdInterpreter<ContentCmd, ContentMsg> {
  const toastTimers = new Map<string, ToastTimerEntry>();

  const clearTimers = (id: string): void => {
    const entry = toastTimers.get(id);
    if (entry?.fadeTimer) {
      clearTimeout(entry.fadeTimer);
    }
    if (entry?.removeTimer) {
      clearTimeout(entry.removeTimer);
    }
    toastTimers.delete(id);
  };

  return {
    HydrateStorage: (_cmd, dispatch) => {
      void Promise.all([
        safeStorageLocalGet([SETTINGS_STORAGE_KEY, HISTORY_STORAGE_KEY, JOIN_SEP_STORAGE_KEY]),
        safeStorageSessionGet(RUNNING_JOBS_STORAGE_KEY),
      ]).then(([localMaybe, sessionMaybe]) => {
        const localRes = fromMaybe<Record<string, unknown>>({}, localMaybe);
        const sessionRes = fromMaybe<Record<string, unknown>>({}, sessionMaybe);
        const savedSettings = localRes[SETTINGS_STORAGE_KEY] as { dir?: unknown } | undefined;
        dispatch({
          kind: "StorageHydrated",
          dir: isDirMode(savedSettings?.dir) ? just(savedSettings.dir) : nothing(),
          joinSepId: isJoinSepId(localRes[JOIN_SEP_STORAGE_KEY])
            ? just(localRes[JOIN_SEP_STORAGE_KEY])
            : nothing(),
          historyItems: Array.isArray(localRes[HISTORY_STORAGE_KEY])
            ? just(
                (localRes[HISTORY_STORAGE_KEY] as HistoryItem[]).map((item) => ({
                  ...item,
                  thumb: toSafeImageDataUrl(item.thumb),
                })),
              )
            : nothing(),
          runningJobs: Array.isArray(sessionRes[RUNNING_JOBS_STORAGE_KEY])
            ? just(
                (sessionRes[RUNNING_JOBS_STORAGE_KEY] as RunningJob[]).map((job) => ({
                  ...job,
                  thumb: toSafeImageDataUrl(job.thumb),
                })),
              )
            : nothing(),
        });
      });
    },

    WriteLocalStorage: ({ items }) => {
      safeStorageLocalSet(items);
    },

    SendRuntimeMessage: ({ message }) => {
      safeSendRuntimeMessage(message);
    },

    HideReaderOverlays: () => {
      try {
        hideReaderOverlays();
      } catch {
        // ページ側の特殊 DOM で失敗しても OCR 本体は続行する
      }
    },

    RestoreReaderOverlays: () => {
      restoreReaderOverlays();
    },

    WaitCleanPaint: ({ rect, overlapsToast }, dispatch) => {
      void waitUntilCleanPaint().then(() => {
        dispatch({ kind: "CleanPaintReady", jobId: createId(), rect, overlapsToast });
      });
    },

    CaptureAndRunOcr: ({ jobId, rect, dir }, dispatch) => {
      void (async () => {
        try {
          const response = await chrome.runtime.sendMessage<
            RuntimeMessage,
            OcrResultResponse | undefined
          >({
            type: "ocr:capture",
            jobId,
            rect,
            dpr: window.devicePixelRatio || 1,
            dir,
          });
          dispatch({
            kind: "OcrResponseReceived",
            jobId,
            response: fromUndefined(response),
          });
        } catch (err: unknown) {
          const rawMsg = err instanceof Error ? err.message : String(err);
          const message = isContextInvalidatedError(err)
            ? "拡張機能が更新されました。ページを再読み込みしてください"
            : `OCR失敗: ${rawMsg}`;
          dispatch({ kind: "OcrRequestFailed", jobId, message });
        }
      })();
    },

    CopyTextFallback: ({ jobId, text }, dispatch) => {
      void copyText(text).then((ok) => {
        dispatch({ kind: "CopyFallbackFinished", jobId, ok, charCount: text.length });
      });
    },

    CopyClipItem: ({ id, text }, dispatch) => {
      void copyText(text).then((ok) => {
        if (ok) {
          dispatch({ kind: "ClipboardCopiedOne", id });
          setTimeout(() => dispatch({ kind: "ClipboardClearCopiedOne", id }), 1100);
        }
      });
    },

    CopyJoinedClips: ({ text }, dispatch) => {
      void copyText(text).then((ok) => {
        if (ok) {
          dispatch({ kind: "ClipboardJoinedCopied", charCount: text.length });
          setTimeout(() => dispatch({ kind: "ClipboardClearJoinedCopied" }), 1400);
        }
      });
    },

    ScheduleDeleteClip: ({ id, delayMs }, dispatch) => {
      setTimeout(() => dispatch({ kind: "DeleteHistoryItemCommitted", id }), delayMs);
    },

    ScheduleToastFade: ({ id, delayMs }, dispatch) => {
      const entry = toastTimers.get(id) ?? {};
      entry.fadeTimer = setTimeout(() => {
        dispatch({ kind: "ToastFadeStarted", id });
      }, delayMs);
      toastTimers.set(id, entry);
    },

    ScheduleToastRemove: ({ id, delayMs }, dispatch) => {
      const entry = toastTimers.get(id) ?? {};
      entry.removeTimer = setTimeout(() => {
        dispatch({ kind: "ToastRemoved", id });
      }, delayMs);
      toastTimers.set(id, entry);
    },

    CancelToastTimers: ({ id }) => {
      clearTimers(id);
    },
  };
}
