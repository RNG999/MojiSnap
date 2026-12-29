import { clampRatio, withCmds, type Transition } from "../../../shared/model";
import type { ToastItem } from "../../../widgets/toast";
import type { ContentCmd } from "./cmd";
import { INITIAL_CLIPBOARD_UI, INITIAL_OVERLAY_UI, type ContentModel } from "./state";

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
    { kind: "CancelToastTimers", id: nextItem.id },
    ...extraCmds,
    ...(durationMs > 0
      ? [{ kind: "ScheduleToastFade" as const, id: nextItem.id, delayMs: durationMs }]
      : []),
  ];
  return withCmds({ ...model, toasts }, cmds);
}

export function showProgressToast(
  model: ContentModel,
  params: {
    readonly id: string;
    readonly message: string;
    readonly progress: number;
    readonly meta?: string;
    readonly extraCmds?: readonly ContentCmd[];
  },
): Transition<ContentModel, ContentCmd> {
  const job = model.activeJobs[params.id];
  return upsertToast(
    model,
    {
      kind: "progress",
      id: params.id,
      message: params.message,
      progress: clampRatio(params.progress),
      meta: params.meta ?? "",
      cancellable: Boolean(job && !job.cancelled),
      leaving: false,
    },
    0,
    params.extraCmds,
  );
}

export function showOkToast(
  model: ContentModel,
  params: {
    readonly id: string;
    readonly message: string;
    readonly meta?: string;
    readonly durationMs?: number;
    readonly extraCmds?: readonly ContentCmd[];
  },
): Transition<ContentModel, ContentCmd> {
  return upsertToast(
    model,
    {
      kind: "ok",
      id: params.id,
      message: params.message,
      meta: params.meta ?? "",
      leaving: false,
    },
    params.durationMs ?? 2200,
    params.extraCmds,
  );
}

export function showCancelToast(
  model: ContentModel,
  id: string,
  extraCmds?: readonly ContentCmd[],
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
  params: {
    readonly id: string;
    readonly message: string;
    readonly durationMs?: number;
    readonly extraCmds?: readonly ContentCmd[];
  },
): Transition<ContentModel, ContentCmd> {
  return upsertToast(
    model,
    { kind: "error", id: params.id, message: params.message, leaving: false },
    params.durationMs ?? 4000,
    params.extraCmds,
  );
}

export function fadeToast(model: ContentModel, id: string): Transition<ContentModel, ContentCmd> {
  return withCmds(
    {
      ...model,
      toasts: model.toasts.map((t) => (t.id === id ? { ...t, leaving: true } : t)),
    },
    [{ kind: "ScheduleToastRemove", id, delayMs: 170 }],
  );
}

export function removeToast(model: ContentModel, id: string): Transition<ContentModel, ContentCmd> {
  return withCmds({ ...model, toasts: model.toasts.filter((t) => t.id !== id) }, [
    { kind: "CancelToastTimers", id },
  ]);
}

export function clickOkToast(
  model: ContentModel,
  id: string,
): Transition<ContentModel, ContentCmd> {
  return withCmds(
    {
      ...model,
      panel: "clipboard",
      overlay: INITIAL_OVERLAY_UI,
      clipboard: INITIAL_CLIPBOARD_UI,
      toasts: model.toasts.filter((t) => t.id !== id),
    },
    [{ kind: "CancelToastTimers", id }],
  );
}
