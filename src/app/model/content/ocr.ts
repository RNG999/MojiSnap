import type { OcrResultResponse } from "../../../entities/ocr";
import {
  matchKind,
  maybe,
  noCmd,
  toNonEmptyText,
  withCmds,
  type Maybe,
  type Rect,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ActiveJobState, ContentModel } from "./state";
import { showCancelToast, showErrorToast, showOkToast, showProgressToast } from "./toast";

function omitJob(
  activeJobs: Readonly<Record<string, ActiveJobState>>,
  jobId: string,
): Record<string, ActiveJobState> {
  const next: Record<string, ActiveJobState> = {};
  for (const [id, state] of Object.entries(activeJobs)) {
    if (id !== jobId) {
      next[id] = state;
    }
  }
  return next;
}

export function handleSelectRect(
  model: ContentModel,
  rect: Rect,
  overlapsToast: boolean,
): Transition<ContentModel, ContentCmd> {
  return withCmds({ ...model, panel: "closed", toastHiddenForCapture: overlapsToast }, [
    { kind: "HideReaderOverlays" },
    { kind: "WaitCleanPaint", rect, overlapsToast },
  ]);
}

export function handleCleanPaintReady(
  model: ContentModel,
  jobId: string,
  rect: Rect,
  overlapsToast: boolean,
): Transition<ContentModel, ContentCmd> {
  const isQueued = Object.keys(model.activeJobs).length > 0;
  const nextModel: ContentModel = {
    ...model,
    activeJobs: { ...model.activeJobs, [jobId]: { cancelled: false } },
  };
  const runCmd: ContentCmd = { kind: "CaptureAndRunOcr", jobId, rect, dir: model.dir };
  if (overlapsToast) {
    return withCmds(nextModel, [runCmd]);
  }
  return showProgressToast(nextModel, {
    id: jobId,
    message: isQueued ? "待機中..." : "OCRを準備中...",
    progress: 0,
    extraCmds: [runCmd],
  });
}

export function handleOcrCaptured(
  model: ContentModel,
  jobId: string,
): Transition<ContentModel, ContentCmd> {
  const baseModel: ContentModel = { ...model, toastHiddenForCapture: false };
  const restoreCmd: ContentCmd = { kind: "RestoreReaderOverlays" };
  const job = baseModel.activeJobs[jobId];
  if (!job || job.cancelled || baseModel.toasts.some((t) => t.id === jobId)) {
    return withCmds(baseModel, [restoreCmd]);
  }
  const activeCount = Object.keys(baseModel.activeJobs).length;
  return showProgressToast(baseModel, {
    id: jobId,
    message: activeCount > 1 ? "待機中..." : "OCRを準備中...",
    progress: 0,
    extraCmds: [restoreCmd],
  });
}

export function handleOcrProgress(
  model: ContentModel,
  jobId: string,
  status: string,
  progress: number,
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[jobId];
  if (!job || job.cancelled) {
    return noCmd(model);
  }
  return showProgressToast(model, {
    id: jobId,
    message: status || "OCR認識中...",
    progress,
  });
}

export function handleOcrResponse(
  model: ContentModel,
  jobId: string,
  response: Maybe<OcrResultResponse>,
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[jobId];
  const cleanedModel: ContentModel = {
    ...model,
    toastHiddenForCapture: false,
    activeJobs: omitJob(model.activeJobs, jobId),
  };
  const restoreCmd: ContentCmd = { kind: "RestoreReaderOverlays" };

  if (job?.cancelled) {
    return showCancelToast(cleanedModel, jobId, [restoreCmd]);
  }
  return maybe(
    showErrorToast(cleanedModel, {
      id: jobId,
      message: "OCR失敗: 不明なエラー",
      extraCmds: [restoreCmd],
    }),
    (res) =>
      matchKind(res, {
        cancelled: () => showCancelToast(cleanedModel, jobId, [restoreCmd]),
        error: ({ error }) =>
          showErrorToast(cleanedModel, {
            id: jobId,
            message: `OCR失敗: ${error}`,
            extraCmds: [restoreCmd],
          }),
        ok: ({ text, copied }) =>
          maybe(
            showErrorToast(cleanedModel, {
              id: jobId,
              message: "テキストを認識できませんでした",
              durationMs: 3000,
              extraCmds: [restoreCmd],
            }),
            (nonEmpty) => {
              if (copied) {
                return showOkToast(cleanedModel, {
                  id: jobId,
                  message: "コピーしました",
                  meta: `${nonEmpty.length}文字`,
                  extraCmds: [restoreCmd],
                });
              }
              return withCmds(cleanedModel, [
                restoreCmd,
                { kind: "CopyTextFallback", jobId, text: nonEmpty },
              ]);
            },
            toNonEmptyText(text),
          ),
      }),
    response,
  );
}

export function handleOcrRequestFailed(
  model: ContentModel,
  jobId: string,
  message: string,
): Transition<ContentModel, ContentCmd> {
  const cleanedModel: ContentModel = {
    ...model,
    toastHiddenForCapture: false,
    activeJobs: omitJob(model.activeJobs, jobId),
  };
  return showErrorToast(cleanedModel, {
    id: jobId,
    message,
    extraCmds: [{ kind: "RestoreReaderOverlays" }],
  });
}

export function handleCopyFallbackFinished(
  model: ContentModel,
  jobId: string,
  ok: boolean,
  charCount: number,
): Transition<ContentModel, ContentCmd> {
  if (ok) {
    return showOkToast(model, {
      id: jobId,
      message: "コピーしました",
      meta: `${charCount}文字`,
    });
  }
  return showErrorToast(model, {
    id: jobId,
    message: "クリップボードへのコピーに失敗しました",
    durationMs: 2200,
  });
}

export function handleCancelJob(
  model: ContentModel,
  jobId: string,
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[jobId];
  if (job?.cancelled) {
    return noCmd(model);
  }
  const cancelCmd: ContentCmd = {
    kind: "SendRuntimeMessage",
    message: { type: "ocr:cancel", jobId },
  };
  if (!job) {
    return withCmds(model, [cancelCmd]);
  }
  const nextModel: ContentModel = {
    ...model,
    activeJobs: { ...model.activeJobs, [jobId]: { cancelled: true } },
  };
  return showProgressToast(nextModel, {
    id: jobId,
    message: "キャンセル中...",
    progress: 0,
    extraCmds: [cancelCmd],
  });
}

export function handleCancelLatestActiveJob(
  model: ContentModel,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "closed") {
    return noCmd(model);
  }
  const latestId = Object.entries(model.activeJobs)
    .toReversed()
    .find(([, job]) => !job.cancelled)?.[0];
  return latestId ? handleCancelJob(model, latestId) : noCmd(model);
}
