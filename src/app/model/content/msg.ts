import type { HistoryItem, JoinSepId } from "../../../entities/clip";
import type { DirMode, OcrResultResponse, RunningJob } from "../../../entities/ocr";
import type { Rect } from "../../../shared/model";

export type ContentMsg =
  | {
      readonly kind: "StorageHydrated";
      readonly dir?: DirMode;
      readonly joinSepId?: JoinSepId;
      readonly historyItems?: readonly HistoryItem[];
      readonly runningJobs?: readonly RunningJob[];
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
  | { readonly kind: "DeleteHistoryItem"; readonly id: string }
  | { readonly kind: "ClearHistory" }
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
      readonly response: OcrResultResponse | undefined;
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
