import {
  clampRatio,
  just,
  matchKind,
  Maybe,
  noCmd,
  nothing,
  withCmds,
  type Transition,
} from "../../../shared/model";
import type { OffscreenCmd } from "./cmd";
import type { OffscreenMsg } from "./msg";
import type { OffscreenModel } from "./state";

const PROGRESS_THROTTLE_MS = 100;

function handleProgressEmitted(
  model: OffscreenModel,
  status: string,
  progress: number,
  now: number,
): Transition<OffscreenModel, OffscreenCmd> {
  if (model.active.kind !== "running") {
    return noCmd(model);
  }
  const { jobId, tabId, lastProgressSentAt, lastProgressStatus } = model.active;
  if (model.cancelledJobIds.includes(jobId)) {
    return noCmd(model);
  }
  const nextStatus = status || "OCR処理中...";
  const clamped = clampRatio(progress);
  if (
    Maybe.contains(lastProgressStatus, nextStatus) &&
    clamped > 0 &&
    clamped < 1 &&
    now - lastProgressSentAt < PROGRESS_THROTTLE_MS
  ) {
    return noCmd(model);
  }
  return withCmds(
    {
      ...model,
      active: {
        kind: "running",
        jobId,
        tabId,
        lastProgressSentAt: now,
        lastProgressStatus: just(nextStatus),
      },
    },
    [
      {
        kind: "SendProgressToBg",
        message: {
          target: "background",
          kind: "ocr:progress",
          jobId,
          tabId,
          status: nextStatus,
          progress: clamped,
          thumb: nothing(),
        },
      },
    ],
  );
}

export function updateOffscreen(
  model: OffscreenModel,
  msg: OffscreenMsg,
): Transition<OffscreenModel, OffscreenCmd> {
  return matchKind(msg, {
    JobStarted: ({ jobId, tabId }) =>
      noCmd({
        ...model,
        active: {
          kind: "running",
          jobId,
          tabId,
          lastProgressSentAt: 0,
          lastProgressStatus: nothing(),
        },
      }),

    ProgressEmitted: ({ status, progress, now }) =>
      handleProgressEmitted(model, status, progress, now),

    ThumbnailReady: ({ jobId, tabId, thumb }) => {
      if (model.cancelledJobIds.includes(jobId)) {
        return noCmd(model);
      }
      return withCmds(model, [
        {
          kind: "SendProgressToBg",
          message: {
            target: "background",
            kind: "ocr:progress",
            jobId,
            tabId,
            status: "レイアウト解析中...",
            progress: 0,
            thumb: just(thumb),
          },
        },
      ]);
    },

    CancelReceived: ({ jobId }) =>
      noCmd({
        ...model,
        cancelledJobIds: model.cancelledJobIds.includes(jobId)
          ? model.cancelledJobIds
          : [...model.cancelledJobIds, jobId],
      }),

    JobFinished: ({ jobId }) =>
      noCmd({
        active:
          model.active.kind === "running" && model.active.jobId === jobId
            ? { kind: "idle" }
            : model.active,
        cancelledJobIds: model.cancelledJobIds.filter((id) => id !== jobId),
      }),
  });
}
