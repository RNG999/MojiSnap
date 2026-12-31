import type { ContentToBackgroundMsg } from "../../../entities/messaging";
import type { OcrResultResponse } from "../../../entities/ocr";
import type { JobId, Maybe, SafeImageDataUrl } from "../../../shared/model";
import type { TabTarget } from "./ops";

/** Where a content page's message came from, as far as the browser says. */
export interface ContentSender {
  readonly tabId: Maybe<number>;
  readonly windowId: Maybe<number>;
}

export type BackgroundMsg =
  | {
      readonly kind: "Content";
      readonly msg: ContentToBackgroundMsg;
      readonly from: ContentSender;
      readonly requestId: string;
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
      readonly kind: "CaptureCompleted";
      readonly jobId: JobId;
      readonly response: OcrResultResponse;
    }
  | {
      readonly kind: "CaptureFailed";
      readonly jobId: JobId;
      readonly error: string;
    }
  | { readonly kind: "OcrToggleRequested"; readonly tab: Maybe<TabTarget> }
  | { readonly kind: "ClipboardToggleRequested"; readonly tab: Maybe<TabTarget> }
  | { readonly kind: "OverlayToggled"; readonly tabId: number; readonly open: boolean };
