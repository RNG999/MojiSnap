import type {
  ContentToBackgroundSignature,
  OffscreenToBackgroundSignature,
  Received,
} from "../../../entities/messaging";
import type { OcrResultResponse } from "../../../entities/ocr";
import type { JobId, Maybe } from "../../../shared/model";
import type { TabTarget } from "./signature";

/** Where a content page's message came from, as far as the browser says. */
export interface ContentSender {
  readonly tabId: Maybe<number>;
  readonly windowId: Maybe<number>;
}

export type BackgroundMsg =
  | {
      readonly kind: "Content";
      readonly msg: Received<ContentToBackgroundSignature>;
      readonly from: ContentSender;
    }
  | {
      readonly kind: "Offscreen";
      readonly msg: Received<OffscreenToBackgroundSignature>;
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
  | { readonly kind: "OverlayToggleRequested"; readonly tab: Maybe<TabTarget> }
  | { readonly kind: "ClipboardToggleRequested"; readonly tab: Maybe<TabTarget> }
  | { readonly kind: "OverlayToggled"; readonly tabId: number; readonly open: boolean };
