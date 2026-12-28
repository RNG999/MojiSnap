import { useCallback, useEffect, useRef, useState } from "react";
import { JOIN_SEPS, type HistoryItem, type JoinSepId } from "../../entities/clip";
import { DIR_MODES, type RunningJob, type ToastItem, type ToastTone } from "../../entities/ocr";
import type { DirMode, OcrResultResponse, Rect, RuntimeMessage } from "../../shared/api";
import {
  HISTORY_STORAGE_KEY,
  JOIN_SEP_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
  SETTINGS_STORAGE_KEY,
} from "../../shared/config";
import { copyText, createId, hideReaderOverlays, restoreReaderOverlays } from "../../shared/lib";
import { themeClass } from "../../shared/ui";
import { ClipboardPanel } from "../../widgets/clipboard";
import { SelectionOverlay } from "../../widgets/overlay";
import { ToastStack } from "../../widgets/toast";

export type MessageHandler = (
  msg: RuntimeMessage,
) => { readonly ok: boolean; readonly open?: boolean } | void;

interface AppProps {
  readonly registerMessageHandler: (handler: MessageHandler | null) => void;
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

function isDirMode(value: unknown): value is DirMode {
  return DIR_MODES.some((m) => m.id === value);
}

function isJoinSepId(value: unknown): value is JoinSepId {
  return JOIN_SEPS.some((s) => s.id === value);
}

export function App({ registerMessageHandler }: AppProps) {
  const [dir, setDir] = useState<DirMode>("auto");
  const [joinSepId, setJoinSepId] = useState<JoinSepId>("blank");
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [clipboardOpen, setClipboardOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState<HistoryItem[]>([]);
  const [runningJobs, setRunningJobs] = useState<RunningJob[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [toastHiddenForCapture, setToastHiddenForCapture] = useState(false);

  const dirRef = useRef<DirMode>("auto");
  const overlayOpenRef = useRef(false);
  const clipboardOpenRef = useRef(false);
  const toastCountRef = useRef(0);
  const activeJobsRef = useRef(new Map<string, { cancelled: boolean }>());
  const toastTimersRef = useRef(
    new Map<
      string,
      {
        timer?: ReturnType<typeof setTimeout>;
        hideTimer?: ReturnType<typeof setTimeout>;
      }
    >(),
  );

  useEffect(() => {
    dirRef.current = dir;
  }, [dir]);
  useEffect(() => {
    overlayOpenRef.current = overlayOpen;
  }, [overlayOpen]);
  useEffect(() => {
    clipboardOpenRef.current = clipboardOpen;
  }, [clipboardOpen]);
  useEffect(() => {
    toastCountRef.current = toasts.length;
  }, [toasts.length]);

  useEffect(() => {
    void chrome.storage.local
      .get([SETTINGS_STORAGE_KEY, HISTORY_STORAGE_KEY, JOIN_SEP_STORAGE_KEY])
      .then((res) => {
        const savedSettings = res[SETTINGS_STORAGE_KEY] as { dir?: unknown } | undefined;
        if (isDirMode(savedSettings?.dir)) {
          setDir(savedSettings.dir);
        }
        if (isJoinSepId(res[JOIN_SEP_STORAGE_KEY])) {
          setJoinSepId(res[JOIN_SEP_STORAGE_KEY]);
        }
        if (Array.isArray(res[HISTORY_STORAGE_KEY])) {
          setHistoryItems(res[HISTORY_STORAGE_KEY] as HistoryItem[]);
        }
      })
      .catch(() => {});

    void chrome.storage.session
      .get(RUNNING_JOBS_STORAGE_KEY)
      .then((res) => {
        if (Array.isArray(res[RUNNING_JOBS_STORAGE_KEY])) {
          setRunningJobs(res[RUNNING_JOBS_STORAGE_KEY] as RunningJob[]);
        }
      })
      .catch(() => {});

    const onChanged = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ): void => {
      if (areaName === "session") {
        if (changes[RUNNING_JOBS_STORAGE_KEY]) {
          const next: unknown = changes[RUNNING_JOBS_STORAGE_KEY].newValue;
          setRunningJobs(Array.isArray(next) ? (next as RunningJob[]) : []);
        }
        return;
      }
      if (areaName !== "local") {
        return;
      }
      if (changes[HISTORY_STORAGE_KEY]) {
        const next: unknown = changes[HISTORY_STORAGE_KEY].newValue;
        setHistoryItems(Array.isArray(next) ? (next as HistoryItem[]) : []);
      }
      if (changes[JOIN_SEP_STORAGE_KEY]) {
        const next: unknown = changes[JOIN_SEP_STORAGE_KEY].newValue;
        if (isJoinSepId(next)) {
          setJoinSepId(next);
        }
      }
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, []);

  const clearToastTimers = useCallback((id: string): void => {
    const t = toastTimersRef.current.get(id);
    if (t?.timer) {
      clearTimeout(t.timer);
    }
    if (t?.hideTimer) {
      clearTimeout(t.hideTimer);
    }
    toastTimersRef.current.delete(id);
  }, []);

  const removeToast = useCallback(
    (id: string): void => {
      clearToastTimers(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearToastTimers],
  );

  const upsertToast = useCallback(
    (
      id: string,
      message: string,
      tone: ToastTone = "info",
      durationMs = 2200,
      progress: number | null = null,
      meta = "",
    ): void => {
      clearToastTimers(id);
      const job = activeJobsRef.current.get(id);
      const cancellable = tone === "info" && Boolean(job && !job.cancelled);

      setToasts((prev) => {
        const exists = prev.some((t) => t.id === id);
        const nextItem: ToastItem = {
          id,
          message,
          tone,
          progress,
          meta,
          cancellable,
          leaving: false,
        };
        if (exists) {
          return prev.map((t) => (t.id === id ? nextItem : t));
        }
        return [...prev, nextItem];
      });

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
          const hideTimer = setTimeout(() => {
            removeToast(id);
          }, 170);
          toastTimersRef.current.set(id, { hideTimer });
        }, durationMs);
        toastTimersRef.current.set(id, { timer });
      }
    },
    [clearToastTimers, removeToast],
  );

  const cancelJob = useCallback(
    (jobId: string): void => {
      const job = activeJobsRef.current.get(jobId);
      if (job) {
        if (job.cancelled) {
          return;
        }
        job.cancelled = true;
        upsertToast(jobId, "キャンセル中...", "info", 0, 0);
      }
      void chrome.runtime.sendMessage({ type: "ocr:cancel", jobId }).catch(() => {});
    },
    [upsertToast],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (
        e.key !== "Escape" ||
        activeJobsRef.current.size === 0 ||
        overlayOpenRef.current ||
        clipboardOpenRef.current
      ) {
        return;
      }
      const ids = Array.from(activeJobsRef.current.keys()).toReversed();
      for (const id of ids) {
        const job = activeJobsRef.current.get(id);
        if (job && !job.cancelled) {
          e.preventDefault();
          e.stopPropagation();
          cancelJob(id);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [cancelJob]);

  const overlapsToastArea = useCallback((rect: Rect): boolean => {
    const toastLeft = window.innerWidth - 280;
    const toastTop = window.innerHeight - Math.max(84, toastCountRef.current * 44 + 44);
    return rect.x + rect.width > toastLeft && rect.y + rect.height > toastTop;
  }, []);

  const runOcr = useCallback(
    async (rect: Rect): Promise<void> => {
      const jobId = createId();
      const isQueued = activeJobsRef.current.size > 0;
      activeJobsRef.current.set(jobId, { cancelled: false });

      if (!overlapsToastArea(rect)) {
        upsertToast(jobId, isQueued ? "待機中..." : "OCRを準備中...", "info", 0, 0);
      }

      try {
        const response = await chrome.runtime.sendMessage<
          RuntimeMessage,
          OcrResultResponse | undefined
        >({
          type: "ocr:capture",
          jobId,
          rect,
          dpr: window.devicePixelRatio || 1,
          dir: dirRef.current,
        });

        const job = activeJobsRef.current.get(jobId);
        if (response?.cancelled || job?.cancelled) {
          upsertToast(jobId, "キャンセルしました", "cancel", 1400);
          return;
        }

        if (!response?.ok) {
          upsertToast(jobId, `OCR失敗: ${response?.error ?? "不明なエラー"}`, "error", 4000);
          return;
        }

        const text = (response.text ?? "").trim();
        if (!text) {
          upsertToast(jobId, "テキストを認識できませんでした", "error", 3000);
          return;
        }

        const ok = response.copied ? true : await copyText(text);
        upsertToast(
          jobId,
          ok ? "コピーしました" : "クリップボードへのコピーに失敗しました",
          ok ? "ok" : "error",
          2200,
          null,
          ok ? `${text.length}文字` : "",
        );
      } catch (err: unknown) {
        upsertToast(
          jobId,
          `OCR失敗: ${err instanceof Error ? err.message : String(err)}`,
          "error",
          4000,
        );
      } finally {
        setToastHiddenForCapture(false);
        activeJobsRef.current.delete(jobId);
        restoreReaderOverlays();
      }
    },
    [overlapsToastArea, upsertToast],
  );

  const handleSelectRect = useCallback(
    async (rect: Rect): Promise<void> => {
      setOverlayOpen(false);
      try {
        hideReaderOverlays();
      } catch {
        // ページ側の特殊 DOM で失敗しても OCR 本体は続行する
      }
      if (overlapsToastArea(rect)) {
        setToastHiddenForCapture(true);
      }
      await waitUntilCleanPaint();
      void runOcr(rect);
    },
    [overlapsToastArea, runOcr],
  );

  useEffect(() => {
    const handler: MessageHandler = (msg) => {
      if (msg.type === "ocr:toggle") {
        const willOpen = !overlayOpenRef.current;
        if (willOpen) {
          setClipboardOpen(false);
          void chrome.runtime.sendMessage({ type: "ocr:warm" }).catch(() => {});
        }
        setOverlayOpen(willOpen);
        return { ok: true, open: willOpen };
      }
      if (msg.type === "ocr:close") {
        setOverlayOpen(false);
        return { ok: true };
      }
      if (msg.type === "clipboard:toggle") {
        const willOpen = !clipboardOpenRef.current;
        if (willOpen) {
          setOverlayOpen(false);
        }
        setClipboardOpen(willOpen);
        return { ok: true };
      }
      if (msg.type === "ocr:captured") {
        restoreReaderOverlays();
        setToastHiddenForCapture(false);
        const job = activeJobsRef.current.get(msg.jobId);
        if (job && !job.cancelled) {
          setToasts((prev) => {
            if (prev.some((t) => t.id === msg.jobId)) {
              return prev;
            }
            return [
              ...prev,
              {
                id: msg.jobId,
                message: activeJobsRef.current.size > 1 ? "待機中..." : "OCRを準備中...",
                tone: "info",
                progress: 0,
                meta: "",
                cancellable: true,
                leaving: false,
              },
            ];
          });
        }
        return { ok: true };
      }
      if (msg.type === "ocr:progress") {
        const job = activeJobsRef.current.get(msg.jobId);
        if (job && !job.cancelled) {
          upsertToast(
            msg.jobId,
            msg.status || "OCR認識中...",
            "info",
            0,
            typeof msg.progress === "number" ? msg.progress : 0,
          );
        }
        return { ok: true };
      }
      return { ok: true };
    };

    registerMessageHandler(handler);
    return () => registerMessageHandler(null);
  }, [registerMessageHandler, upsertToast]);

  const handleChangeDir = useCallback((next: DirMode): void => {
    setDir(next);
    void chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: { dir: next } }).catch(() => {});
  }, []);

  const handleChangeJoinSep = useCallback((next: JoinSepId): void => {
    setJoinSepId(next);
    void chrome.storage.local.set({ [JOIN_SEP_STORAGE_KEY]: next }).catch(() => {});
  }, []);

  const handleDeleteHistoryItem = useCallback((id: string): void => {
    setHistoryItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      void chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: next }).catch(() => {});
      return next;
    });
  }, []);

  const handleClearHistory = useCallback((): void => {
    setHistoryItems([]);
    void chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: [] }).catch(() => {});
  }, []);

  return (
    <div className={themeClass}>
      {overlayOpen && (
        <SelectionOverlay
          dir={dir}
          historyCount={historyItems.length}
          onChangeDir={handleChangeDir}
          onSelectRect={(rect) => void handleSelectRect(rect)}
          onOpenClipboard={() => {
            setOverlayOpen(false);
            setClipboardOpen(true);
          }}
          onClose={() => setOverlayOpen(false)}
        />
      )}

      <ToastStack
        items={toasts}
        hidden={toastHiddenForCapture || clipboardOpen}
        onCancel={cancelJob}
        onClickOk={(id) => {
          removeToast(id);
          setOverlayOpen(false);
          setClipboardOpen(true);
        }}
      />

      {clipboardOpen && (
        <ClipboardPanel
          items={historyItems}
          runningJobs={runningJobs}
          joinSepId={joinSepId}
          onChangeJoinSep={handleChangeJoinSep}
          onCancelJob={cancelJob}
          onDeleteItem={handleDeleteHistoryItem}
          onClearAll={handleClearHistory}
          onClose={() => setClipboardOpen(false)}
        />
      )}
    </div>
  );
}
