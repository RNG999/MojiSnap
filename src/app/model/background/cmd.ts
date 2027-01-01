import type { CallNo } from "../../../entities/messaging";
import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import type {
  CaptureScale,
  JobId,
  Maybe,
  NonEmptyText,
  NonEmptyRect,
  SafeImageDataUrl,
} from "../../../shared/model";
import type { BackgroundOp, TabTarget } from "./signature";

/** An operation is a command as it is; the others are sequences of operations (program.ts). */
export type BackgroundCmd =
  | BackgroundOp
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
      readonly kind: "ReplyCapture";
      readonly jobId: JobId;
      readonly response: OcrResultResponse;
      readonly clip: Maybe<{
        readonly text: NonEmptyText;
        readonly thumb: Maybe<SafeImageDataUrl>;
      }>;
    }
  | {
      readonly kind: "ToggleOcrOverlay";
      readonly tab: Maybe<TabTarget>;
      readonly previous: Maybe<number>;
    }
  | { readonly kind: "ToggleClipboardPanel"; readonly tab: Maybe<TabTarget> }
  | { readonly kind: "WarmOcr" }
  | {
      readonly kind: "WriteClipboard";
      readonly callNo: CallNo<{ readonly ok: boolean }>;
      readonly text: string;
    };
