import {
  clampRatio,
  nothing,
  withCmds,
  type Maybe,
  type ToastItem,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import { INITIAL_CLIPBOARD_PANEL, type ContentModel } from "./state";

function toastScope(id: string): string {
  return `toast:${id}`;
}

function upsertToast(
  model: ContentModel,
  nextItem: ToastItem,
  durationMs: number,
  extraCmds: readonly ContentCmd[] = [],
): Transition<ContentModel, ContentCmd> {
  const exists = model.toasts.some((t) => t.id === nextItem.id);
  const toasts = exists
    ? model.toasts.map((t) => (t.id === nextItem.id ? nextItem : t))
    : [...model.toasts, nextItem];

  const cmds: readonly ContentCmd[] = [
    { kind: "CancelSleeps", scope: toastScope(nextItem.id) },
    ...extraCmds,
    ...(durationMs > 0
      ? [
          {
            kind: "DispatchAfter" as const,
            delayMs: durationMs,
            scope: toastScope(nextItem.id),
            msg: { kind: "ToastFadeStarted" as const, id: nextItem.id },
          },
        ]
      : []),
  ];
  return withCmds({ ...model, toasts }, cmds);
}

export function showProgressToast(
  model: ContentModel,
  {
    id,
    message,
    progress,
    meta = nothing(),
    extraCmds = [],
  }: {
    readonly id: string;
    readonly message: string;
    readonly progress: number;
    readonly meta?: Maybe<string>;
    readonly extraCmds?: readonly ContentCmd[];
  },
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[id];
  return upsertToast(
    model,
    {
      kind: "progress",
      id,
      message,
      progress: clampRatio(progress),
      meta,
      cancellable: Boolean(job && !job.cancelled),
      leaving: false,
    },
    0,
    extraCmds,
  );
}

export function showOkToast(
  model: ContentModel,
  {
    id,
    message,
    meta = nothing(),
    durationMs = 2200,
    extraCmds = [],
  }: {
    readonly id: string;
    readonly message: string;
    readonly meta?: Maybe<string>;
    readonly durationMs?: number;
    readonly extraCmds?: readonly ContentCmd[];
  },
): Transition<ContentModel, ContentCmd> {
  return upsertToast(
    model,
    {
      kind: "ok",
      id,
      message,
      meta,
      leaving: false,
    },
    durationMs,
    extraCmds,
  );
}

export function showCancelToast(
  model: ContentModel,
  id: string,
  extraCmds: readonly ContentCmd[] = [],
): Transition<ContentModel, ContentCmd> {
  return upsertToast(
    model,
    { kind: "cancel", id, message: "キャンセルしました", leaving: false },
    1400,
    extraCmds,
  );
}

export function showErrorToast(
  model: ContentModel,
  {
    id,
    message,
    durationMs = 4000,
    extraCmds = [],
  }: {
    readonly id: string;
    readonly message: string;
    readonly durationMs?: number;
    readonly extraCmds?: readonly ContentCmd[];
  },
): Transition<ContentModel, ContentCmd> {
  return upsertToast(model, { kind: "error", id, message, leaving: false }, durationMs, extraCmds);
}

export function fadeToast(model: ContentModel, id: string): Transition<ContentModel, ContentCmd> {
  return withCmds(
    {
      ...model,
      toasts: model.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
    },
    [
      {
        kind: "DispatchAfter",
        delayMs: 170,
        scope: toastScope(id),
        msg: { kind: "ToastRemoved", id },
      },
    ],
  );
}

export function removeToast(model: ContentModel, id: string): Transition<ContentModel, ContentCmd> {
  return withCmds({ ...model, toasts: model.toasts.filter((t) => t.id !== id) }, [
    { kind: "CancelSleeps", scope: toastScope(id) },
  ]);
}

export function clickOkToast(
  model: ContentModel,
  id: string,
): Transition<ContentModel, ContentCmd> {
  return withCmds(
    {
      ...model,
      panel: INITIAL_CLIPBOARD_PANEL,
      toasts: model.toasts.filter((t) => t.id !== id),
    },
    [{ kind: "CancelSleeps", scope: toastScope(id) }],
  );
}
