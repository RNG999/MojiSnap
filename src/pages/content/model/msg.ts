import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { DirMode, OcrResultResponse, RunningJob } from "../../../entities/ocr";
import type { ClipId, JobId, Maybe, Rect } from "../../../shared/model";

export type ContentMsg =
  | {
      readonly kind: "StorageHydrated";
      readonly dir: Maybe<DirMode>;
      readonly copySepId: Maybe<CopySepId>;
      readonly clips: Maybe<readonly ClipItem[]>;
      readonly runningJobs: Maybe<readonly RunningJob[]>;
    }
  | { readonly kind: "ClipsChanged"; readonly items: readonly ClipItem[] }
  | { readonly kind: "CopySepChanged"; readonly copySepId: CopySepId }
  | { readonly kind: "RunningJobsChanged"; readonly jobs: readonly RunningJob[] }
  | { readonly kind: "ToggleOverlay" }
  | { readonly kind: "OpenOverlay" }
  | { readonly kind: "CloseOverlay" }
  | { readonly kind: "ToggleClipboard" }
  | { readonly kind: "OpenClipboard" }
  | { readonly kind: "CloseClipboard" }
  | { readonly kind: "ChangeDir"; readonly dir: DirMode }
  | { readonly kind: "ChangeCopySep"; readonly copySepId: CopySepId }
  | { readonly kind: "DeleteClip"; readonly id: ClipId }
  | { readonly kind: "DeleteClipCommitted"; readonly id: ClipId }
  | { readonly kind: "ClearClips" }
  | { readonly kind: "OverlayTogglePanel" }
  | { readonly kind: "OverlayPointerDown"; readonly x: number; readonly y: number }
  | { readonly kind: "OverlayPointerMove"; readonly x: number; readonly y: number }
  | { readonly kind: "OverlayPointerUp"; readonly x: number; readonly y: number }
  | { readonly kind: "ViewportResized"; readonly width: number; readonly height: number }
  | { readonly kind: "ClockTicked"; readonly now: number }
  | { readonly kind: "OverlayPointerCancel" }
  | { readonly kind: "OverlayHideGuide" }
  | { readonly kind: "ClipboardSearchChanged"; readonly query: string }
  | { readonly kind: "ClipboardClearSearch" }
  | { readonly kind: "ClipboardFocusSearch" }
  | { readonly kind: "ClipboardBlurSearch" }
  | { readonly kind: "ClipboardConfirmSearch" }
  | { readonly kind: "ClipboardFocusItem"; readonly id: ClipId }
  | { readonly kind: "ClipboardMoveFocus"; readonly delta: -1 | 1 }
  | { readonly kind: "ClipboardActivateFocused"; readonly mode: "copy" | "preview" | "select" }
  | { readonly kind: "ClipboardToggleSelect"; readonly id: ClipId }
  | { readonly kind: "ClipboardClearSelection" }
  | { readonly kind: "ClipboardTogglePreview"; readonly id: ClipId }
  | { readonly kind: "ClipboardClosePreview" }
  | { readonly kind: "ClipboardCopyOne"; readonly item: ClipItem }
  | { readonly kind: "ClipboardCopiedOne"; readonly id: ClipId }
  | { readonly kind: "ClipboardClearCopiedOne"; readonly id: ClipId }
  | { readonly kind: "ClipboardBatchCopy" }
  | { readonly kind: "ClipboardBatchCopied"; readonly charCount: number }
  | { readonly kind: "ClipboardClearBatchCopied" }
  | { readonly kind: "ClipboardZoom"; readonly src: string }
  | { readonly kind: "ClipboardCloseZoom" }
  | {
      readonly kind: "CleanPaintReady";
      readonly jobId: JobId;
      readonly rect: Rect;
      readonly overlapsToast: boolean;
    }
  | { readonly kind: "OcrCaptured"; readonly jobId: JobId }
  | {
      readonly kind: "OcrProgress";
      readonly jobId: JobId;
      readonly status: string;
      readonly progress: number;
    }
  | {
      readonly kind: "OcrResponseReceived";
      readonly jobId: JobId;
      readonly response: Maybe<OcrResultResponse>;
    }
  | { readonly kind: "OcrRequestFailed"; readonly jobId: JobId; readonly message: string }
  | {
      readonly kind: "CopyFallbackFinished";
      readonly jobId: JobId;
      readonly ok: boolean;
      readonly charCount: number;
    }
  | { readonly kind: "CancelJob"; readonly jobId: JobId }
  | { readonly kind: "CancelLatestActiveJob" }
  | { readonly kind: "ToastFadeStarted"; readonly id: string }
  | { readonly kind: "ToastRemoved"; readonly id: string }
  | { readonly kind: "ClickOkToast"; readonly id: string };
