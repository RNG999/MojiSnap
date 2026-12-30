import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import type { CaptureScale, JobId, Maybe, Rect, SafeImageDataUrl } from "../../../shared/model";

export type BackgroundMsg =
  | {
      readonly kind: "CaptureRequested";
      readonly jobId: JobId;
      readonly tabId: Maybe<number>;
      readonly windowId: Maybe<number>;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly dir: DirMode;
    }
  | {
      readonly kind: "ProgressReported";
      readonly jobId: JobId;
      readonly tabId: Maybe<number>;
      readonly status: string;
      readonly progress: number;
      readonly thumb: Maybe<SafeImageDataUrl>;
    }
  | {
      readonly kind: "CancelRequested";
      readonly jobId: Maybe<JobId>;
      readonly senderTabId: Maybe<number>;
    }
  | {
      readonly kind: "CaptureCompleted";
      readonly jobId: JobId;
      readonly response: OcrResultResponse;
    }
  | {
      readonly kind: "CaptureFailed";
      readonly jobId: JobId;
      readonly error: string;
    };
