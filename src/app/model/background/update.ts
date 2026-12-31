import type { ContentToBackgroundMsg } from "../../../entities/messaging";
import type { DirMode, OcrResultResponse, RunningJob } from "../../../entities/ocr";
import {
  clampRatio,
  isNonEmptyRect,
  just,
  matchKind,
  Maybe,
  maybe,
  noCmd,
  nothing,
  toNonEmptyText,
  withCmds,
  ZERO_RATIO,
  type CaptureScale,
  type JobId,
  type NonEmptyRect,
  type SafeImageDataUrl,
  type Transition,
} from "../../../shared/model";
import type { BackgroundCmd } from "./cmd";
import type { BackgroundMsg, ContentSender } from "./msg";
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

interface CaptureRequest {
  readonly jobId: JobId;
  readonly tabId: Maybe<number>;
  readonly windowId: Maybe<number>;
  readonly rect: NonEmptyRect;
  readonly scale: CaptureScale;
  readonly dir: DirMode;
}

function handleCaptureRequested(
  model: BackgroundModel,
  msg: CaptureRequest,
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
        thumb: nothing(),
        cancelled: false,
      };
      const nextJobs = { ...model.jobs, [msg.jobId]: nextJob };
      const overlayTabId = Maybe.contains(model.overlayTabId, tabId)
        ? nothing<number>()
        : model.overlayTabId;
      return withCmds({ jobs: nextJobs, overlayTabId }, [
        { kind: "SaveRunningJobs", jobs: toRunningJobs(nextJobs) },
        {
          kind: "RunCaptureFlow",
          jobId: msg.jobId,
          tabId,
          windowId,
          rect: msg.rect,
          scale: msg.scale,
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
  const progress = clampRatio(msg.progress);
  const updated: BackgroundJob = {
    ...job,
    status: msg.status,
    progress,
    thumb: msg.thumb.kind === "just" ? msg.thumb : job.thumb,
  };
  const nextJobs = { ...model.jobs, [msg.jobId]: updated };
  const cmds: readonly BackgroundCmd[] = [
    { kind: "SaveRunningJobs", jobs: toRunningJobs(nextJobs) },
    ...maybe<number, readonly BackgroundCmd[]>(
      [],
      (tabId) => [
        {
          kind: "NotifyTab",
          tabId,
          message: { kind: "ocr:progress", jobId: msg.jobId, status: msg.status, progress },
        },
      ],
      msg.tabId,
    ),
  ];
  return withCmds({ ...model, jobs: nextJobs }, cmds);
}

function handleCancelRequested(
  model: BackgroundModel,
  jobId: JobId,
): Transition<BackgroundModel, BackgroundCmd> {
  const job = model.jobs[jobId];
  if (!job || job.cancelled) {
    return noCmd(model);
  }
  const nextJobs = { ...model.jobs, [jobId]: { ...job, cancelled: true } };
  return withCmds({ ...model, jobs: nextJobs }, [
    { kind: "SaveRunningJobs", jobs: toRunningJobs(nextJobs) },
    { kind: "CancelOcrOffscreen", jobId },
  ]);
}

function handleCaptureCompleted(
  model: BackgroundModel,
  jobId: JobId,
  response: OcrResultResponse,
): Transition<BackgroundModel, BackgroundCmd> {
  const job = model.jobs[jobId];
  const nextJobs = omitJob(model.jobs, jobId);
  const syncCmd: BackgroundCmd = { kind: "SaveRunningJobs", jobs: toRunningJobs(nextJobs) };

  if (job?.cancelled) {
    return withCmds({ ...model, jobs: nextJobs }, [
      syncCmd,
      { kind: "ReplyCapture", jobId, response: { kind: "cancelled" }, clip: nothing() },
    ]);
  }
  const clip =
    response.kind === "ok"
      ? maybe(
          nothing<{
            readonly text: ReturnType<typeof toNonEmptyText> extends Maybe<infer T> ? T : never;
            readonly thumb: Maybe<SafeImageDataUrl>;
          }>(),
          (text) => just({ text, thumb: response.thumb }),
          toNonEmptyText(response.text),
        )
      : nothing();
  return withCmds({ ...model, jobs: nextJobs }, [
    syncCmd,
    { kind: "ReplyCapture", jobId, response, clip },
  ]);
}

function handleCaptureFailed(
  model: BackgroundModel,
  jobId: JobId,
  error: string,
): Transition<BackgroundModel, BackgroundCmd> {
  const nextJobs = omitJob(model.jobs, jobId);
  return withCmds({ ...model, jobs: nextJobs }, [
    { kind: "SaveRunningJobs", jobs: toRunningJobs(nextJobs) },
    { kind: "ReplyCapture", jobId, response: { kind: "error", error }, clip: nothing() },
  ]);
}

function updateFromContent(
  model: BackgroundModel,
  own: ContentToBackgroundMsg,
  from: ContentSender,
  requestId: string,
): Transition<BackgroundModel, BackgroundCmd> {
  return matchKind(own, {
    "ocr:warm": () => withCmds(model, [{ kind: "WarmOcr" }]),
    "ocr:cancel": ({ jobId }) => handleCancelRequested(model, jobId),
    "ocr:capture": ({ jobId, rect, scale, dir }) =>
      isNonEmptyRect(rect)
        ? handleCaptureRequested(model, { jobId, ...from, rect, scale, dir })
        : withCmds(model, [
            {
              kind: "ReplyCapture",
              jobId,
              response: { kind: "error", error: "選択範囲が不正です" },
              clip: nothing(),
            },
          ]),
    "clipboard:write": ({ text }) => withCmds(model, [{ kind: "WriteClipboard", requestId, text }]),
    "clips:delete": ({ id }) => withCmds(model, [{ kind: "DeleteClip", id }]),
    "clips:clear": () => withCmds(model, [{ kind: "ClearClips" }]),
  });
}

export function updateBackground(
  model: BackgroundModel,
  msg: BackgroundMsg,
): Transition<BackgroundModel, BackgroundCmd> {
  return matchKind(msg, {
    Content: ({ msg: own, from, requestId }) => updateFromContent(model, own, from, requestId),
    ProgressReported: (m) => handleProgressReported(model, m),
    CaptureCompleted: ({ jobId, response }) => handleCaptureCompleted(model, jobId, response),
    CaptureFailed: ({ jobId, error }) => handleCaptureFailed(model, jobId, error),
    OcrToggleRequested: ({ tab }) =>
      withCmds(model, [{ kind: "ToggleOcrOverlay", tab, previous: model.overlayTabId }]),
    ClipboardToggleRequested: ({ tab }) => withCmds(model, [{ kind: "ToggleClipboardPanel", tab }]),
    OverlayToggled: ({ tabId, open }) =>
      noCmd({ ...model, overlayTabId: open ? just(tabId) : nothing() }),
  });
}
