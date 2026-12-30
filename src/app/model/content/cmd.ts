import type { DirMode } from "../../../entities/ocr";
import type { ClipId, JobId, Rect } from "../../../shared/model";
import type { ContentToBgMsg } from "../messages";

export type ContentCmd =
  | { readonly kind: "HydrateStorage" }
  | { readonly kind: "WriteLocalStorage"; readonly items: Record<string, unknown> }
  | { readonly kind: "SendRuntimeMessage"; readonly message: ContentToBgMsg }
  | { readonly kind: "WaitCleanPaint"; readonly rect: Rect; readonly overlapsToast: boolean }
  | {
      readonly kind: "CaptureAndRunOcr";
      readonly jobId: JobId;
      readonly rect: Rect;
      readonly dir: DirMode;
    }
  | { readonly kind: "CopyTextFallback"; readonly jobId: JobId; readonly text: string }
  | { readonly kind: "CopyClipItem"; readonly id: ClipId; readonly text: string }
  | { readonly kind: "CopyBatchClips"; readonly text: string }
  | { readonly kind: "ScheduleDeleteClip"; readonly id: ClipId; readonly delayMs: number }
  | { readonly kind: "ScheduleToastFade"; readonly id: string; readonly delayMs: number }
  | { readonly kind: "ScheduleToastRemove"; readonly id: string; readonly delayMs: number }
  | { readonly kind: "CancelToastTimers"; readonly id: string }
  | { readonly kind: "FocusClipboardSearch" }
  | { readonly kind: "BlurClipboardSearch" }
  | { readonly kind: "ScrollFocusedClipIntoView"; readonly delayMs: number };
