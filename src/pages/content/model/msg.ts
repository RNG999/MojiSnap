import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { BackgroundToContentSignature, Received } from "../../../entities/messaging";
import type { WritingMode, OcrReply, RunningJob } from "../../../entities/ocr";
import type { ClipId, JobId, Maybe, Rect } from "../../../shared/model";
import type { ClipboardMsg } from "../../../widgets/clipboard/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";

export type KeyMsg =
  | { readonly kind: "BlurClipboardSearch" }
  | { readonly kind: "MoveClipCursor"; readonly delta: -1 | 1 }
  | { readonly kind: "ConfirmClipboardSearch" }
  | { readonly kind: "ActivateClipAtCursor"; readonly mode: "copy" | "preview" | "select" }
  | { readonly kind: "FocusClipboardSearch" }
  | { readonly kind: "CancelLatestActiveJob" };

export type ContentMsg =
  | {
      readonly kind: "StorageHydrated";
      readonly writingMode: Maybe<WritingMode>;
      readonly copySepId: Maybe<CopySepId>;
      readonly clips: Maybe<readonly ClipItem[]>;
      readonly runningJobs: Maybe<readonly RunningJob[]>;
    }
  | { readonly kind: "ClipsChanged"; readonly items: readonly ClipItem[] }
  | { readonly kind: "CopySepChanged"; readonly copySepId: CopySepId }
  | { readonly kind: "RunningJobsChanged"; readonly jobs: readonly RunningJob[] }
  | { readonly kind: "ClipRemovalAnimationFinished"; readonly id: ClipId }
  | { readonly kind: "ViewportResized"; readonly width: number; readonly height: number }
  | { readonly kind: "ClockTicked"; readonly now: number }
  | { readonly kind: "ClipCopied"; readonly id: ClipId }
  | { readonly kind: "ClipCopiedMarkExpired"; readonly id: ClipId }
  | { readonly kind: "SelectedClipsCopied"; readonly charCount: number }
  | { readonly kind: "SelectedClipsCopiedMarkExpired" }
  | {
      readonly kind: "RepaintedWithoutExtensionUi";
      readonly jobId: JobId;
      readonly rect: Rect;
      readonly overlapsToast: boolean;
    }
  | {
      readonly kind: "OcrReplyReceived";
      readonly jobId: JobId;
      readonly response: Maybe<OcrReply>;
    }
  | { readonly kind: "OcrRequestFailed"; readonly jobId: JobId; readonly message: string }
  | {
      readonly kind: "CopyFallbackFinished";
      readonly jobId: JobId;
      readonly ok: boolean;
      readonly charCount: number;
    }
  | { readonly kind: "ToastFadeStarted"; readonly id: string }
  | { readonly kind: "ToastRemoved"; readonly id: string }
  | {
      readonly kind: "Background";
      readonly msg: Received<BackgroundToContentSignature>;
    }
  | { readonly kind: "Key"; readonly msg: KeyMsg }
  | { readonly kind: "Overlay"; readonly msg: OverlayMsg }
  | { readonly kind: "Clipboard"; readonly msg: ClipboardMsg }
  | { readonly kind: "Toast"; readonly msg: ToastMsg };
