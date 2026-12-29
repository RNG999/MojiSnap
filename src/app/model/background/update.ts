import type { OcrResultResponse, RunningJob } from "../../../entities/ocr";
import {
  clampRatio,
  just,
  matchKind,
  Maybe,
  maybe,
  noCmd,
  nothing,
  toNonEmptyText,
  toSafeImageDataUrl,
  withCmds,
  ZERO_RATIO,
  type JobId,
  type Transition,
} from "../../../shared/model";
import type { BackgroundCmd } from "./cmd";
import type { BackgroundMsg } from "./msg";
import type { BackgroundJob, BackgroundModel } from "./state";

function toRunningJobs(jobs: Readonly<Record<string, BackgroundJob>>): readonly RunningJob[] {
  return Object.values(jobs)
    .filter((job) => !job.cancelled)
    .map((job) => ({
      id: job.id,
      status: job.status,
      progress: job.progress,
      thumb: job.thumb,
    }));
}

function omitJob(
  jobs: Readonly<Record<string, BackgroundJob>>,
  jobId: string,
): Readonly<Record<string, BackgroundJob>> {
  return Object.fromEntries(Object.entries(jobs).filter(([id]) => id !== jobId));
}

function matchesCancelTarget(
  job: BackgroundJob,
  targetJobId: Maybe<JobId>,
  senderTabId: Maybe<number>,
): boolean {
  if (job.cancelled) {
    return false;
  }
  return maybe(
    maybe(true, (tabId) => Maybe.contains(job.tabId, tabId), senderTabId),
    (id) => job.id === id,
    targetJobId,
  );
}

function handleCaptureRequested(
  model: BackgroundModel,
  msg: Extract<BackgroundMsg, { readonly kind: "CaptureRequested" }>,
): Transition<BackgroundModel, BackgroundCmd> {
  const target = Maybe.gen(function* () {
    const tabId = yield* Maybe.unwrap(msg.tabId);
    const windowId = yield* Maybe.unwrap(msg.windowId);
    return { tabId, windowId };
  });

  return maybe<
    { readonly tabId: number; readonly windowId: number },
    Transition<BackgroundModel, BackgroundCmd>
  >(
    withCmds(model, [
      {
        kind: "ReplyCapture",
        jobId: msg.jobId,
        response: { kind: "error", error: "タブ情報を取得できませんでした" },
        clip: nothing(),
      },
    ]),
    ({ tabId, windowId }) => {
      const hasExisting = Object.values(model.jobs).some((job) => !job.cancelled);
      const nextJob: BackgroundJob = {
        id: msg.jobId,
        tabId: just(tabId),
        status: hasExisting ? "待機中..." : "OCRを準備中...",
        progress: ZERO_RATIO,
        thumb: "",
        cancelled: false,
      };
      const nextJobs = { ...model.jobs, [msg.jobId]: nextJob };
      return withCmds({ jobs: nextJobs }, [
        { kind: "SyncRunningJobs", jobs: toRunningJobs(nextJobs) },
        { kind: "ClearOverlayTab", tabId },
        {
          kind: "RunCaptureFlow",
          jobId: msg.jobId,
          tabId,
          windowId,
          rect: msg.rect,
          dpr: msg.dpr,
          dir: msg.dir,
        },
      ]);
    },
    target,
  );
}

function handleProgressReported(
  model: BackgroundModel,
  msg: Extract<BackgroundMsg, { readonly kind: "ProgressReported" }>,
): Transition<BackgroundModel, BackgroundCmd> {
  const job = model.jobs[msg.jobId];
  if (!job || job.cancelled) {
    return noCmd(model);
  }
  const status = msg.status || "OCR認識中...";
  const progress = clampRatio(msg.progress);
  const safeThumb = msg.thumb ? toSafeImageDataUrl(msg.thumb) : "";
  const updated: BackgroundJob = {
    ...job,
    status,
    progress,
    thumb: safeThumb || job.thumb,
  };
  const nextJobs = { ...model.jobs, [msg.jobId]: updated };
  const cmds: readonly BackgroundCmd[] = [
    { kind: "SyncRunningJobs", jobs: toRunningJobs(nextJobs) },
    ...maybe<number, readonly BackgroundCmd[]>(
      [],
      (tabId) => [{ kind: "ForwardProgressToTab", tabId, jobId: msg.jobId, status, progress }],
      msg.tabId,
    ),
  ];
  return withCmds({ jobs: nextJobs }, cmds);
}

function handleCancelRequested(
  model: BackgroundModel,
  msg: Extract<BackgroundMsg, { readonly kind: "CancelRequested" }>,
): Transition<BackgroundModel, BackgroundCmd> {
  const targetIds = Object.values(model.jobs)
    .filter((job) => matchesCancelTarget(job, msg.jobId, msg.senderTabId))
    .map((job) => job.id);

  if (targetIds.length === 0) {
    return noCmd(model);
  }
  const targetSet = new Set<string>(targetIds);
  const nextJobs = Object.fromEntries(
    Object.entries(model.jobs).map(([id, job]) => [
      id,
      targetSet.has(id) ? { ...job, cancelled: true } : job,
    ]),
  );
  const cancelCmds: readonly BackgroundCmd[] = targetIds.map((jobId) => ({
    kind: "ForwardCancelToOffscreen",
    jobId,
  }));
  return withCmds({ jobs: nextJobs }, [
    { kind: "SyncRunningJobs", jobs: toRunningJobs(nextJobs) },
    ...cancelCmds,
  ]);
}

function handleCaptureCompleted(
  model: BackgroundModel,
  jobId: JobId,
  response: OcrResultResponse,
): Transition<BackgroundModel, BackgroundCmd> {
  const job = model.jobs[jobId];
  const wasCancelled = response.kind === "cancelled" || Boolean(job?.cancelled);
  const nextJobs = omitJob(model.jobs, jobId);
  const syncCmd: BackgroundCmd = { kind: "SyncRunningJobs", jobs: toRunningJobs(nextJobs) };

  if (wasCancelled) {
    return withCmds({ jobs: nextJobs }, [
      syncCmd,
      { kind: "ReplyCapture", jobId, response: { kind: "cancelled" }, clip: nothing() },
    ]);
  }
  const clip =
    response.kind === "ok"
      ? maybe(
          nothing<{
            readonly text: ReturnType<typeof toNonEmptyText> extends Maybe<infer T> ? T : never;
            readonly thumb: string;
          }>(),
          (text) => just({ text, thumb: response.thumb }),
          toNonEmptyText(response.text),
        )
      : nothing();
  return withCmds({ jobs: nextJobs }, [syncCmd, { kind: "ReplyCapture", jobId, response, clip }]);
}

function handleCaptureFailed(
  model: BackgroundModel,
  jobId: JobId,
  error: string,
): Transition<BackgroundModel, BackgroundCmd> {
  const nextJobs = omitJob(model.jobs, jobId);
  return withCmds({ jobs: nextJobs }, [
    { kind: "SyncRunningJobs", jobs: toRunningJobs(nextJobs) },
    { kind: "ReplyCapture", jobId, response: { kind: "error", error }, clip: nothing() },
  ]);
}

export function updateBackground(
  model: BackgroundModel,
  msg: BackgroundMsg,
): Transition<BackgroundModel, BackgroundCmd> {
  return matchKind(msg, {
    CaptureRequested: (m) => handleCaptureRequested(model, m),
    ProgressReported: (m) => handleProgressReported(model, m),
    CancelRequested: (m) => handleCancelRequested(model, m),
    CaptureCompleted: ({ jobId, response }) => handleCaptureCompleted(model, jobId, response),
    CaptureFailed: ({ jobId, error }) => handleCaptureFailed(model, jobId, error),
  });
}
