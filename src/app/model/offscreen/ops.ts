import type { DirMode, OcrResultResponse } from "../../../entities/ocr";
import {
  perform,
  type CaptureScale,
  type Effect,
  type JobId,
  type Maybe,
  type NonEmptyRect,
  type Result,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type { OffscreenToBackgroundMsg } from "../../../entities/messaging";

export interface OcrRunRequest {
  readonly jobId: JobId;
  readonly dataUrl: string;
  readonly rect: NonEmptyRect;
  readonly scale: CaptureScale;
  readonly dir: DirMode;
  readonly tabId: number;
}

export type OffscreenOp =
  | { readonly kind: "SendProgressToBackground"; readonly message: OffscreenToBackgroundMsg }
  | { readonly kind: "ReadJobCancelled"; readonly jobId: JobId }
  | { readonly kind: "CancelJob"; readonly jobId: JobId }
  | {
      readonly kind: "CropImage";
      readonly jobId: JobId;
      readonly dataUrl: string;
      readonly rect: NonEmptyRect;
      readonly scale: CaptureScale;
    }
  | { readonly kind: "RecognizeText"; readonly jobId: JobId; readonly dir: DirMode }
  | { readonly kind: "CopyText"; readonly text: string }
  | { readonly kind: "ReleaseJob"; readonly jobId: JobId }
  | { readonly kind: "SendRunReply"; readonly jobId: JobId; readonly response: OcrResultResponse }
  | { readonly kind: "WarmOcrEngine" }
  | { readonly kind: "SendCopyReply"; readonly requestId: string; readonly ok: boolean };

export interface OffscreenOutcomes {
  readonly SendProgressToBackground: undefined;
  readonly ReadJobCancelled: boolean;
  readonly CancelJob: undefined;
  /** The cropped image stays with the handler; the answer is its thumbnail. */
  readonly CropImage: Result<Maybe<SafeImageDataUrl>, string>;
  readonly RecognizeText: Result<string, string>;
  readonly CopyText: boolean;
  readonly ReleaseJob: undefined;
  readonly SendRunReply: undefined;
  readonly WarmOcrEngine: undefined;
  readonly SendCopyReply: undefined;
}

export type OffscreenEffect<A> = Effect<OffscreenOp, OffscreenOutcomes, A>;

export function offscreenPerform<O extends OffscreenOp>(
  op: O,
): OffscreenEffect<OffscreenOutcomes[O["kind"]]> {
  return perform<OffscreenOp, OffscreenOutcomes, O>(op);
}
