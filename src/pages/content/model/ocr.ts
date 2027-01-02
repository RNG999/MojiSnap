import type { OcrReply } from "../../../entities/ocr";
import {
  isJobId,
  just,
  matchKind,
  maybe,
  noCmd,
  toNonEmptyText,
  withCmds,
  type JobId,
  type Maybe,
  type Rect,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import { CLOSED_PANEL, type ActiveJobState, type ContentModel } from "./state";
import { showCancelToast, showErrorToast, showOkToast, showProgressToast } from "./toast";

function omitJob(
  activeJobs: Readonly<Record<string, ActiveJobState>>,
  jobId: JobId,
): Readonly<Record<string, ActiveJobState>> {
  return Object.fromEntries(Object.entries(activeJobs).filter(([id]) => id !== jobId));
}

export function handleSelectRect(
  model: ContentModel,
  rect: Rect,
  overlapsToast: boolean,
): Transition<ContentModel, ContentCmd> {
  return withCmds(
    {
      ...model,
      panel: CLOSED_PANEL,
      toastHiddenForCapture: overlapsToast,
    },
    [{ kind: "WaitForRepaintWithoutExtensionUi", rect, overlapsToast }],
  );
}

export function handleRepaintedWithoutExtensionUi(
  model: ContentModel,
  jobId: JobId,
  rect: Rect,
  overlapsToast: boolean,
): Transition<ContentModel, ContentCmd> {
  const isQueued = Object.keys(model.activeJobs).length > 0;
  const nextModel: ContentModel = {
    ...model,
    activeJobs: { ...model.activeJobs, [jobId]: { cancelled: false } },
  };
  const runCmd: ContentCmd = {
    kind: "CaptureAndRunOcr",
    jobId,
    rect,
    writingMode: model.writingMode,
  };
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
  jobId: JobId,
): Transition<ContentModel, ContentCmd> {
  const baseModel: ContentModel = { ...model, toastHiddenForCapture: false };
  const job = baseModel.activeJobs[jobId];
  if (!job || job.cancelled || baseModel.toasts.some((t) => t.id === jobId)) {
    return noCmd(baseModel);
  }
  const activeCount = Object.keys(baseModel.activeJobs).length;
  return showProgressToast(baseModel, {
    id: jobId,
    message: activeCount > 1 ? "待機中..." : "OCRを準備中...",
    progress: 0,
  });
}

export function handleOcrProgress(
  model: ContentModel,
  jobId: JobId,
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

export function handleOcrReply(
  model: ContentModel,
  jobId: JobId,
  response: Maybe<OcrReply>,
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[jobId];
  const cleanedModel: ContentModel = {
    ...model,
    toastHiddenForCapture: false,
    activeJobs: omitJob(model.activeJobs, jobId),
  };
  if (job?.cancelled) {
    return showCancelToast(cleanedModel, jobId);
  }
  return maybe(
    response,
    showErrorToast(cleanedModel, {
      id: jobId,
      message: "OCR失敗: 不明なエラー",
    }),
    (ocrResponse) =>
      matchKind(ocrResponse, {
        cancelled: () => showCancelToast(cleanedModel, jobId),
        error: ({ error }) =>
          showErrorToast(cleanedModel, {
            id: jobId,
            message: `OCR失敗: ${error}`,
          }),
        recognized: ({ text, copied }) =>
          maybe(
            toNonEmptyText(text),
            showErrorToast(cleanedModel, {
              id: jobId,
              message: "テキストを認識できませんでした",
              durationMs: 3000,
            }),
            (nonEmpty) => {
              if (copied) {
                return showOkToast(cleanedModel, {
                  id: jobId,
                  message: "コピーしました",
                  meta: just(`${nonEmpty.length}文字`),
                });
              }
              return withCmds(cleanedModel, [{ kind: "CopyTextFallback", jobId, text: nonEmpty }]);
            },
          ),
      }),
  );
}

export function handleOcrRequestFailed(
  model: ContentModel,
  jobId: JobId,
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
  });
}

export function handleCopyFallbackFinished(
  model: ContentModel,
  jobId: JobId,
  ok: boolean,
  charCount: number,
): Transition<ContentModel, ContentCmd> {
  if (ok) {
    return showOkToast(model, {
      id: jobId,
      message: "コピーしました",
      meta: just(`${charCount}文字`),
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
  jobId: JobId,
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[jobId];
  if (job?.cancelled) {
    return noCmd(model);
  }
  const cancelCmd: ContentCmd = { kind: "ocr:cancel", jobId };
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
  if (model.panel.kind !== "closed") {
    return noCmd(model);
  }
  const latestId = Object.entries(model.activeJobs)
    .toReversed()
    .find(([, job]) => !job.cancelled)?.[0];
  return isJobId(latestId) ? handleCancelJob(model, latestId) : noCmd(model);
}
