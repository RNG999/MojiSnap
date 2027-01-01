import type { OcrResultResponse } from "../../../entities/ocr";
import {
  perform,
  type Effect,
  type JobId,
  type Maybe,
  type Result,
  type Size,
} from "../../../shared/model";
import type {
  BackgroundToContentResponses,
  ContentToBackgroundMsg,
  Reply,
} from "../../../entities/messaging";

export type ContentOp =
  | { readonly kind: "ReadLocalStorage"; readonly keys: readonly string[] }
  | { readonly kind: "ReadSessionStorage"; readonly key: string }
  | { readonly kind: "WriteLocalStorage"; readonly items: Record<string, unknown> }
  | { readonly kind: "SendRuntimeMessage"; readonly message: ContentToBackgroundMsg }
  | { readonly kind: "WaitForFrame"; readonly withinMs: number }
  | { readonly kind: "CreateJobId" }
  | { readonly kind: "ReadViewportSize" }
  | { readonly kind: "ReadNow" }
  | {
      readonly kind: "RequestCapture";
      readonly request: Extract<ContentToBackgroundMsg, { readonly kind: "ocr:capture" }>;
    }
  | { readonly kind: "CopyText"; readonly text: string }
  | { readonly kind: "Sleep"; readonly ms: number; readonly scope: string }
  | { readonly kind: "CancelSleeps"; readonly scope: string }
  | { readonly kind: "FocusClipboardSearch" }
  | { readonly kind: "BlurClipboardSearch" }
  | { readonly kind: "ReadReducedMotion" }
  | { readonly kind: "ScrollFocusedClip"; readonly behavior: "auto" | "smooth" }
  | Reply<BackgroundToContentResponses>;

export interface CaptureFailure {
  readonly message: string;
  readonly contextInvalidated: boolean;
}

export interface ContentOutcomes {
  readonly ReadLocalStorage: Maybe<Record<string, unknown>>;
  readonly ReadSessionStorage: Maybe<Record<string, unknown>>;
  readonly WriteLocalStorage: undefined;
  readonly SendRuntimeMessage: undefined;
  readonly WaitForFrame: "arrived" | "timedOut";
  readonly CreateJobId: JobId;
  readonly ReadViewportSize: Size;
  readonly ReadNow: number;
  readonly RequestCapture: Result<Maybe<OcrResultResponse>, CaptureFailure>;
  readonly CopyText: boolean;
  readonly Sleep: "elapsed" | "cancelled";
  readonly CancelSleeps: undefined;
  readonly FocusClipboardSearch: undefined;
  readonly BlurClipboardSearch: undefined;
  readonly ReadReducedMotion: boolean;
  readonly ScrollFocusedClip: undefined;
  readonly Reply: undefined;
}

export type ContentEffect<A> = Effect<ContentOp, ContentOutcomes, A>;

export function contentPerform<O extends ContentOp>(
  op: O,
): ContentEffect<ContentOutcomes[O["kind"]]> {
  return perform<ContentOp, ContentOutcomes, O>(op);
}
