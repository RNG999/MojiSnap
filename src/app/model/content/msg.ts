import type { HistoryItem, JoinSepId } from "../../../entities/clip";
import type { DirMode, OcrResultResponse, RunningJob } from "../../../entities/ocr";
import type { ClipId, Maybe, Rect } from "../../../shared/model";

export type ContentMsg =
  | {
      readonly kind: "StorageHydrated";
      readonly dir: Maybe<DirMode>;
      readonly joinSepId: Maybe<JoinSepId>;
      readonly historyItems: Maybe<readonly HistoryItem[]>;
      readonly runningJobs: Maybe<readonly RunningJob[]>;
    }
  | { readonly kind: "HistoryChanged"; readonly items: readonly HistoryItem[] }
  | { readonly kind: "JoinSepChanged"; readonly joinSepId: JoinSepId }
  | { readonly kind: "RunningJobsChanged"; readonly jobs: readonly RunningJob[] }
  | { readonly kind: "ToggleOverlay" }
  | { readonly kind: "OpenOverlay" }
  | { readonly kind: "CloseOverlay" }
  | { readonly kind: "ToggleClipboard" }
  | { readonly kind: "OpenClipboard" }
  | { readonly kind: "CloseClipboard" }
  | { readonly kind: "ChangeDir"; readonly dir: DirMode }
  | { readonly kind: "ChangeJoinSep"; readonly joinSepId: JoinSepId }
  | { readonly kind: "DeleteHistoryItem"; readonly id: ClipId }
  | { readonly kind: "DeleteHistoryItemCommitted"; readonly id: ClipId }
  | { readonly kind: "ClearHistory" }
  | { readonly kind: "OverlayTogglePanel" }
  | { readonly kind: "OverlayPointerDown"; readonly x: number; readonly y: number }
  | { readonly kind: "OverlayPointerMove"; readonly x: number; readonly y: number }
  | {
      readonly kind: "OverlayPointerUp";
      readonly x: number;
      readonly y: number;
      readonly viewportWidth: number;
      readonly viewportHeight: number;
    }
  | { readonly kind: "OverlayPointerCancel" }
  | { readonly kind: "OverlayHideGuide" }
  | { readonly kind: "ClipboardToggleSelect"; readonly id: ClipId }
  | { readonly kind: "ClipboardClearSelection" }
  | { readonly kind: "ClipboardTogglePreview"; readonly id: ClipId }
  | { readonly kind: "ClipboardClosePreview" }
  | { readonly kind: "ClipboardCopyOne"; readonly item: HistoryItem }
  | { readonly kind: "ClipboardCopiedOne"; readonly id: ClipId }
  | { readonly kind: "ClipboardClearCopiedOne"; readonly id: ClipId }
  | { readonly kind: "ClipboardJoinCopy" }
  | { readonly kind: "ClipboardJoinedCopied"; readonly charCount: number }
  | { readonly kind: "ClipboardClearJoinedCopied" }
  | { readonly kind: "ClipboardZoom"; readonly src: string }
  | { readonly kind: "ClipboardCloseZoom" }
  | { readonly kind: "SelectRect"; readonly rect: Rect; readonly overlapsToast: boolean }
  | {
      readonly kind: "CleanPaintReady";
      readonly jobId: string;
      readonly rect: Rect;
      readonly overlapsToast: boolean;
    }
  | { readonly kind: "OcrCaptured"; readonly jobId: string }
  | {
      readonly kind: "OcrProgress";
      readonly jobId: string;
      readonly status: string;
      readonly progress: number;
    }
  | {
      readonly kind: "OcrResponseReceived";
      readonly jobId: string;
      readonly response: Maybe<OcrResultResponse>;
    }
  | { readonly kind: "OcrRequestFailed"; readonly jobId: string; readonly message: string }
  | {
      readonly kind: "CopyFallbackFinished";
      readonly jobId: string;
      readonly ok: boolean;
      readonly charCount: number;
    }
  | { readonly kind: "CancelJob"; readonly jobId: string }
  | { readonly kind: "CancelLatestActiveJob" }
  | { readonly kind: "ToastFadeStarted"; readonly id: string }
  | { readonly kind: "ToastRemoved"; readonly id: string }
  | { readonly kind: "ClickOkToast"; readonly id: string };
