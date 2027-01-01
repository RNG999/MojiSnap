import type { OcrResultResponse } from "../../../entities/ocr";
import {
  perform,
  type OpOf,
  type OutcomeOf,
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

export interface CaptureFailure {
  readonly message: string;
  readonly contextInvalidated: boolean;
}

export interface ContentSignature {
  readonly ReadLocalStorage: {
    readonly in: { readonly keys: readonly string[] };
    readonly out: Maybe<Record<string, unknown>>;
  };
  readonly ReadSessionStorage: {
    readonly in: { readonly key: string };
    readonly out: Maybe<Record<string, unknown>>;
  };
  readonly WriteLocalStorage: {
    readonly in: { readonly items: Record<string, unknown> };
    readonly out: undefined;
  };
  readonly SendRuntimeMessage: {
    readonly in: { readonly message: ContentToBackgroundMsg };
    readonly out: undefined;
  };
  readonly WaitForFrame: {
    readonly in: { readonly withinMs: number };
    readonly out: "arrived" | "timedOut";
  };
  readonly CreateJobId: { readonly in: Record<never, never>; readonly out: JobId };
  readonly ReadViewportSize: { readonly in: Record<never, never>; readonly out: Size };
  readonly ReadNow: { readonly in: Record<never, never>; readonly out: number };
  readonly RequestCapture: {
    readonly in: {
      readonly request: Extract<ContentToBackgroundMsg, { readonly kind: "ocr:capture" }>;
    };
    readonly out: Result<Maybe<OcrResultResponse>, CaptureFailure>;
  };
  readonly CopyText: { readonly in: { readonly text: string }; readonly out: boolean };
  readonly Sleep: {
    readonly in: { readonly ms: number; readonly scope: string };
    readonly out: "elapsed" | "cancelled";
  };
  readonly CancelSleeps: { readonly in: { readonly scope: string }; readonly out: undefined };
  readonly FocusClipboardSearch: { readonly in: Record<never, never>; readonly out: undefined };
  readonly BlurClipboardSearch: { readonly in: Record<never, never>; readonly out: undefined };
  readonly ReadReducedMotion: { readonly in: Record<never, never>; readonly out: boolean };
  readonly ScrollFocusedClip: {
    readonly in: { readonly behavior: "auto" | "smooth" };
    readonly out: undefined;
  };
  readonly Reply: { readonly in: Reply<BackgroundToContentResponses>; readonly out: undefined };
}

export type ContentOp = OpOf<ContentSignature>;

export type ContentEffect<A> = Effect<ContentSignature, A>;

export function contentPerform<K extends keyof ContentSignature>(
  op: OpOf<ContentSignature, K>,
): ContentEffect<OutcomeOf<ContentSignature, K>> {
  return perform<ContentSignature, K>(op);
}
