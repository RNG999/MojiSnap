import type { WritingMode, OcrFailure, OcrResultResponse } from "../../../entities/ocr";
import {
  perform,
  type CaptureScale,
  type Effect,
  type JobId,
  type Maybe,
  type OpOf,
  type OutcomeOf,
  type NonEmptyRect,
  type Result,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type {
  BackgroundToOffscreenSignature,
  OffscreenToBackgroundSignature,
  Told,
  Reply,
} from "../../../entities/messaging";

export interface OcrRunRequest {
  readonly jobId: JobId;
  readonly dataUrl: string;
  readonly rect: NonEmptyRect;
  readonly scale: CaptureScale;
  readonly writingMode: WritingMode;
  readonly tabId: number;
}

interface OwnSignature {
  readonly ReadJobCancelled: { readonly in: { readonly jobId: JobId }; readonly out: boolean };
  readonly CancelJob: { readonly in: { readonly jobId: JobId }; readonly out: undefined };
  /** The cropped image stays with the handler; the outcome is its thumbnail. */
  readonly CropImage: {
    readonly in: {
      readonly jobId: JobId;
      readonly dataUrl: string;
      readonly rect: NonEmptyRect;
      readonly scale: CaptureScale;
    };
    readonly out: Result<Maybe<SafeImageDataUrl>, string>;
  };
  readonly RecognizeText: {
    readonly in: { readonly jobId: JobId; readonly writingMode: WritingMode };
    readonly out: Result<string, OcrFailure>;
  };
  readonly CopyText: { readonly in: { readonly text: string }; readonly out: boolean };
  readonly ReleaseJob: { readonly in: { readonly jobId: JobId }; readonly out: undefined };
  readonly WarmOcrEngine: { readonly in: Record<never, never>; readonly out: undefined };
  readonly Reply: {
    readonly in: Reply<BackgroundToOffscreenSignature>;
    readonly out: undefined;
  };
}

export type OffscreenSignature = OwnSignature &
  Told<OffscreenToBackgroundSignature, "ocr:progress">;

export type OffscreenOp = OpOf<OffscreenSignature>;

export type OffscreenEffect<A> = Effect<OffscreenSignature, A>;

export function offscreenPerform<K extends keyof OffscreenSignature>(
  op: OpOf<OffscreenSignature, K>,
): OffscreenEffect<OutcomeOf<OffscreenSignature, K>> {
  return perform<OffscreenSignature, K>(op);
}

/**
 * Ends a job's body where it is, with the response the job then has: nothing is an outcome of
 * `EndJob`, so nothing resumes it. It is handled in this layer, and is no operation of the runtime.
 */
export interface JobEndSignature {
  readonly EndJob: { readonly in: { readonly response: OcrResultResponse }; readonly out: never };
}

/** What the body of a job performs: the runtime's operations, and ending early. */
export type JobSignature = OffscreenSignature & JobEndSignature;

export type JobEffect<A> = Effect<JobSignature, A>;

export function jobPerform<K extends keyof JobSignature>(
  op: OpOf<JobSignature, K>,
): JobEffect<OutcomeOf<JobSignature, K>> {
  return perform<JobSignature, K>(op);
}
