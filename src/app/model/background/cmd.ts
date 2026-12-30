import type { DirMode, OcrResultResponse, RunningJob } from "../../../entities/ocr";
import type {
  CaptureScale,
  JobId,
  Maybe,
  NonEmptyText,
  Ratio,
  NonEmptyRect,
  SafeImageDataUrl,
} from "../../../shared/model";

export type BackgroundCmd =
  | { readonly kind: "SyncRunningJobs"; readonly jobs: readonly RunningJob[] }
  | { readonly kind: "ClearOverlayTab"; readonly tabId: number }
  | {
      readonly kind: "RunCaptureFlow";
      readonly jobId: JobId;
      readonly tabId: number;
      readonly windowId: number;
      readonly rect: NonEmptyRect;
      readonly scale: CaptureScale;
      readonly dir: DirMode;
    }
  | {
      readonly kind: "ForwardProgressToTab";
      readonly tabId: number;
      readonly jobId: JobId;
      readonly status: string;
      readonly progress: Ratio;
    }
  | { readonly kind: "ForwardCancelToOffscreen"; readonly jobId: JobId }
  | {
      readonly kind: "ReplyCapture";
      readonly jobId: JobId;
      readonly response: OcrResultResponse;
      readonly clip: Maybe<{
        readonly text: NonEmptyText;
        readonly thumb: Maybe<SafeImageDataUrl>;
      }>;
    };
