import type { DirMode } from "../../../entities/ocr";
import type { ClipId, JobId, Rect } from "../../../shared/model";
import type { ContentMsg } from "./msg";
import type { ContentOp } from "./signature";

/** An operation is a command as it is; the others are sequences of operations (program.ts). */
export type ContentCmd =
  | ContentOp
  | { readonly kind: "HydrateStorage" }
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
  | { readonly kind: "ScrollFocusedClipIntoView"; readonly delayMs: number }
  | { readonly kind: "WatchClock"; readonly afterMs: number }
  | {
      readonly kind: "DispatchAfter";
      readonly delayMs: number;
      readonly scope: string;
      readonly msg: ContentMsg;
    };
