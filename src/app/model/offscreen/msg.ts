import type { JobId, SafeImageDataUrl } from "../../../shared/model";

export type OffscreenMsg =
  | { readonly kind: "JobStarted"; readonly jobId: JobId; readonly tabId: number }
  | {
      readonly kind: "ProgressEmitted";
      readonly status: string;
      readonly progress: number;
      readonly now: number;
    }
  | {
      readonly kind: "ThumbnailReady";
      readonly jobId: JobId;
      readonly tabId: number;
      readonly thumb: SafeImageDataUrl;
    }
  | { readonly kind: "CancelReceived"; readonly jobId: JobId }
  | { readonly kind: "JobFinished"; readonly jobId: JobId };
