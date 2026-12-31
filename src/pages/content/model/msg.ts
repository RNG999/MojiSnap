import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { DirMode, OcrResultResponse, RunningJob } from "../../../entities/ocr";
import type { ClipId, JobId, Maybe, Rect } from "../../../shared/model";
import type { ClipboardMsg } from "../../../widgets/clipboard/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";

export type KeyMsg =
  | { readonly kind: "CloseOverlay" }
  | { readonly kind: "OverlayTogglePanel" }
  | { readonly kind: "ChangeDir"; readonly dir: DirMode }
  | { readonly kind: "OpenClipboard" }
  | { readonly kind: "ClipboardClearSearch" }
  | { readonly kind: "ClipboardBlurSearch" }
  | { readonly kind: "CloseClipboard" }
  | { readonly kind: "ClipboardMoveFocus"; readonly delta: -1 | 1 }
  | { readonly kind: "ClipboardConfirmSearch" }
  | { readonly kind: "ClipboardBatchCopy" }
  | { readonly kind: "ClipboardActivateFocused"; readonly mode: "copy" | "preview" | "select" }
  | { readonly kind: "ClipboardClosePreview" }
  | { readonly kind: "ClipboardCloseZoom" }
  | { readonly kind: "OpenOverlay" }
  | { readonly kind: "ClipboardFocusSearch" }
  | { readonly kind: "CancelLatestActiveJob" };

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
  | { readonly kind: "CloseOverlay" }
  | { readonly kind: "ToggleClipboard" }
  | { readonly kind: "DeleteClipCommitted"; readonly id: ClipId }
  | { readonly kind: "ViewportResized"; readonly width: number; readonly height: number }
  | { readonly kind: "ClockTicked"; readonly now: number }
  | { readonly kind: "ClipboardCopiedOne"; readonly id: ClipId }
  | { readonly kind: "ClipboardClearCopiedOne"; readonly id: ClipId }
  | { readonly kind: "ClipboardBatchCopied"; readonly charCount: number }
  | { readonly kind: "ClipboardClearBatchCopied" }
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
  | { readonly kind: "ToastFadeStarted"; readonly id: string }
  | { readonly kind: "ToastRemoved"; readonly id: string }
  | { readonly kind: "Key"; readonly msg: KeyMsg }
  | { readonly kind: "Overlay"; readonly msg: OverlayMsg }
  | { readonly kind: "Clipboard"; readonly msg: ClipboardMsg }
  | { readonly kind: "Toast"; readonly msg: ToastMsg };
