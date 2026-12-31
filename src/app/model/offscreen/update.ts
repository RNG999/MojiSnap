import {
  clampRatio,
  just,
  matchKind,
  Maybe,
  noCmd,
  nothing,
  withCmds,
  type JobId,
  type Transition,
} from "../../../shared/model";
import type { OffscreenCmd } from "./cmd";
import type { OffscreenMsg } from "./msg";
import type { OcrRunRequest } from "./ops";
import type { OffscreenModel } from "./state";

const PROGRESS_THROTTLE_MS = 100;
/** A cancel whose job never arrives is dropped once this many newer ones are kept. */
const MAX_CANCELLED_JOBS = 64;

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
        kind: "SendProgressToBackground",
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

function startJob(
  model: OffscreenModel,
  request: OcrRunRequest,
): Transition<OffscreenModel, OffscreenCmd> {
  return withCmds(
    {
      ...model,
      active: {
        kind: "running",
        jobId: request.jobId,
        tabId: request.tabId,
        lastProgressSentAt: 0,
        lastProgressStatus: nothing(),
      },
    },
    [{ kind: "RunOcrJob", request }],
  );
}

function replyCancelled(jobId: JobId): OffscreenCmd {
  return { kind: "SendRunReply", jobId, response: { kind: "cancelled" } };
}

export function updateOffscreen(
  model: OffscreenModel,
  msg: OffscreenMsg,
): Transition<OffscreenModel, OffscreenCmd> {
  return matchKind(msg, {
    RunRequested: ({ request }) => {
      const { jobId } = request;
      if (model.cancelledJobIds.includes(jobId)) {
        return withCmds(
          { ...model, cancelledJobIds: model.cancelledJobIds.filter((id) => id !== jobId) },
          [replyCancelled(jobId)],
        );
      }
      return model.active.kind === "idle"
        ? startJob(model, request)
        : noCmd({ ...model, queue: [...model.queue, request] });
    },

    ProgressEmitted: ({ status, progress, now }) =>
      handleProgressEmitted(model, status, progress, now),

    CancelReceived: ({ jobId }) => {
      if (model.queue.some((request) => request.jobId === jobId)) {
        return withCmds(
          { ...model, queue: model.queue.filter((request) => request.jobId !== jobId) },
          [replyCancelled(jobId)],
        );
      }
      if (model.cancelledJobIds.includes(jobId)) {
        return noCmd(model);
      }
      const cancelled = {
        ...model,
        cancelledJobIds: [...model.cancelledJobIds, jobId].slice(-MAX_CANCELLED_JOBS),
      };
      return model.active.kind === "running" && model.active.jobId === jobId
        ? withCmds(cancelled, [{ kind: "CancelJob", jobId }])
        : noCmd(cancelled);
    },

    JobFinished: ({ jobId }) => {
      const cancelledJobIds = model.cancelledJobIds.filter((id) => id !== jobId);
      if (model.active.kind !== "running" || model.active.jobId !== jobId) {
        return noCmd({ ...model, cancelledJobIds });
      }
      const [next, ...queue] = model.queue;
      const idle: OffscreenModel = { active: { kind: "idle" }, queue, cancelledJobIds };
      return next === undefined ? noCmd(idle) : startJob(idle, next);
    },

    WarmRequested: () => withCmds(model, [{ kind: "WarmOcrEngine" }]),

    ClipboardWriteRequested: ({ requestId, text }) =>
      withCmds(model, [{ kind: "WriteClipboard", requestId, text }]),
  });
}
