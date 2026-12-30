import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import type {
  CaptureScale,
  JobId,
  Maybe,
  NonEmptyRect,
  SafeImageDataUrl,
} from "../../../shared/model";

export type BackgroundMsg =
  | {
      readonly kind: "CaptureRequested";
      readonly jobId: JobId;
      readonly tabId: Maybe<number>;
      readonly windowId: Maybe<number>;
      readonly rect: NonEmptyRect;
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
      readonly jobId: JobId;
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
