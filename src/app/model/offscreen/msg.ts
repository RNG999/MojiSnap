import type { JobId } from "../../../shared/model";
import type { OcrRunRequest } from "./ops";

export type OffscreenMsg =
  | { readonly kind: "RunRequested"; readonly request: OcrRunRequest }
  | {
      readonly kind: "ProgressEmitted";
      readonly status: string;
      readonly progress: number;
      readonly now: number;
    }
  | { readonly kind: "CancelReceived"; readonly jobId: JobId }
  | { readonly kind: "JobFinished"; readonly jobId: JobId }
  | { readonly kind: "WarmRequested" }
  | { readonly kind: "ClipboardWriteRequested"; readonly requestId: string; readonly text: string };
