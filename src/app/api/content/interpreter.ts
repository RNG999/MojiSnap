import { isCopySepId, parseClipItems } from "../../../entities/clip";
import { isDirMode, parseRunningJobs } from "../../../entities/ocr";
import {
  copyText,
  createId,
  isContextInvalidatedError,
  safeSendRuntimeMessage,
  safeStorageLocalGet,
  safeStorageLocalSet,
  safeStorageSessionGet,
} from "../../../shared/api";
import {
  COPY_SEP_STORAGE_KEY,
  CLIP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../../shared/config";
import { isRecord } from "../../../shared/lib/guard";
import {
  asJobId,
  fromMaybe,
  just,
  maybe,
  nothing,
  type CmdInterpreter,
  type Maybe,
} from "../../../shared/model";
import type { ContentCmd } from "../../model/content/cmd";
import type { ContentMsg } from "../../model/content/msg";
import { sendToBackground } from "../channels";

/** The offscreen page can write to the clipboard when this page cannot. */
function copyViaBackground(text: string): Promise<boolean> {
  return sendToBackground({ kind: "clipboard:write", text }).then((response) =>
    maybe(false, ({ ok }) => ok, response),
  );
}

type Timer = ReturnType<typeof setTimeout>;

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

export interface ContentDomHandles {
  readonly focusSearch: () => void;
  readonly blurActive: () => void;
  readonly scrollFocusedIntoView: (delayMs: number) => void;
}

export function createShadowDomHandles(shadow: ShadowRoot): ContentDomHandles {
  let scrollTimer: Maybe<ReturnType<typeof setTimeout>> = nothing();
  return {
    focusSearch: () => {
      shadow.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
    },
    blurActive: () => {
      if (shadow.activeElement instanceof HTMLElement) {
        shadow.activeElement.blur();
      }
    },
    scrollFocusedIntoView: (delayMs) => {
      maybe(undefined, (timer) => clearTimeout(timer), scrollTimer);
      scrollTimer = nothing();
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const behavior: ScrollBehavior = reducedMotion ? "auto" : "smooth";
      const effectiveDelay = reducedMotion ? 0 : delayMs;
      const run = (): void => {
        shadow.querySelector<HTMLElement>('[data-focused="true"]')?.scrollIntoView({
          block: "nearest",
          behavior,
        });
      };
      if (effectiveDelay > 0) {
        scrollTimer = just(
          setTimeout(() => {
            scrollTimer = nothing();
            requestAnimationFrame(run);
          }, effectiveDelay),
        );
      } else {
        requestAnimationFrame(run);
      }
    },
  };
}

export function createContentInterpreter(
  dom: ContentDomHandles,
): CmdInterpreter<ContentCmd, ContentMsg> {
  const toastTimers = new Map<string, readonly Timer[]>();
  const keepTimer = (id: string, timer: Timer): void => {
    toastTimers.set(id, [...(toastTimers.get(id) ?? []), timer]);
  };

  const clearTimers = (id: string): void => {
    for (const timer of toastTimers.get(id) ?? []) {
      clearTimeout(timer);
    }
    toastTimers.delete(id);
  };

  return {
    HydrateStorage: (_cmd, dispatch) => {
      void Promise.all([
        safeStorageLocalGet([SETTINGS_STORAGE_KEY, CLIP_STORAGE_KEY, COPY_SEP_STORAGE_KEY]),
        safeStorageSessionGet(RUNNING_JOBS_STORAGE_KEY),
      ]).then(([localMaybe, sessionMaybe]) => {
        const localRes = fromMaybe<Record<string, unknown>>({}, localMaybe);
        const sessionRes = fromMaybe<Record<string, unknown>>({}, sessionMaybe);
        const rawSettings = localRes[SETTINGS_STORAGE_KEY];
        const savedDir = isRecord(rawSettings) ? rawSettings["dir"] : undefined;
        dispatch({
          kind: "StorageHydrated",
          dir: isDirMode(savedDir) ? just(savedDir) : nothing(),
          copySepId: isCopySepId(localRes[COPY_SEP_STORAGE_KEY])
            ? just(localRes[COPY_SEP_STORAGE_KEY])
            : nothing(),
          clips: Array.isArray(localRes[CLIP_STORAGE_KEY])
            ? just(parseClipItems(localRes[CLIP_STORAGE_KEY]))
            : nothing(),
          runningJobs: Array.isArray(sessionRes[RUNNING_JOBS_STORAGE_KEY])
            ? just(parseRunningJobs(sessionRes[RUNNING_JOBS_STORAGE_KEY]))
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

    WaitCleanPaint: ({ rect, overlapsToast }, dispatch) => {
      void waitUntilCleanPaint().then(() => {
        dispatch({ kind: "CleanPaintReady", jobId: asJobId(createId()), rect, overlapsToast });
      });
    },

    CaptureAndRunOcr: ({ jobId, rect, dir }, dispatch) => {
      void (async () => {
        try {
          const response = await sendToBackground({
            kind: "ocr:capture",
            jobId,
            rect,
            scale: {
              kind: "viewport",
              size: { width: window.innerWidth, height: window.innerHeight },
            },
            dir,
          });
          dispatch({
            kind: "OcrResponseReceived",
            jobId,
            response,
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
      void copyText(text, copyViaBackground).then((ok) => {
        dispatch({ kind: "CopyFallbackFinished", jobId, ok, charCount: text.length });
      });
    },

    CopyClipItem: ({ id, text }, dispatch) => {
      void copyText(text, copyViaBackground).then((ok) => {
        if (ok) {
          dispatch({ kind: "ClipboardCopiedOne", id });
          setTimeout(() => dispatch({ kind: "ClipboardClearCopiedOne", id }), 1100);
        }
      });
    },

    CopyBatchClips: ({ text }, dispatch) => {
      void copyText(text, copyViaBackground).then((ok) => {
        if (ok) {
          dispatch({ kind: "ClipboardBatchCopied", charCount: text.length });
          setTimeout(() => dispatch({ kind: "ClipboardClearBatchCopied" }), 1400);
        }
      });
    },

    ScheduleDeleteClip: ({ id, delayMs }, dispatch) => {
      setTimeout(() => dispatch({ kind: "DeleteClipCommitted", id }), delayMs);
    },

    ScheduleToastFade: ({ id, delayMs }, dispatch) => {
      keepTimer(
        id,
        setTimeout(() => {
          dispatch({ kind: "ToastFadeStarted", id });
        }, delayMs),
      );
    },

    ScheduleToastRemove: ({ id, delayMs }, dispatch) => {
      keepTimer(
        id,
        setTimeout(() => {
          dispatch({ kind: "ToastRemoved", id });
        }, delayMs),
      );
    },

    CancelToastTimers: ({ id }) => {
      clearTimers(id);
    },

    FocusClipboardSearch: () => {
      dom.focusSearch();
    },

    BlurClipboardSearch: () => {
      dom.blurActive();
    },

    ScrollFocusedClipIntoView: ({ delayMs }) => {
      dom.scrollFocusedIntoView(delayMs);
    },
  };
}
