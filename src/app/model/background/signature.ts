import type { OcrResultResponse, RunningJob } from "../../../entities/ocr";
import {
  perform,
  type OpOf,
  type OutcomeOf,
  type ClipId,
  type Effect,
  type JobId,
  type Maybe,
  type NonEmptyText,
  type Result,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type {
  BackgroundToContentMsg,
  BackgroundToOffscreenMsg,
  ContentToBackgroundResponses,
  OffscreenToBackgroundResponses,
  Reply,
} from "../../../entities/messaging";

export interface TabTarget {
  readonly id: number;
  readonly url: Maybe<string>;
}

export interface BackgroundSignature {
  readonly SaveRunningJobs: {
    readonly in: { readonly jobs: readonly RunningJob[] };
    readonly out: undefined;
  };
  readonly ReadActiveTab: { readonly in: Record<never, never>; readonly out: Maybe<TabTarget> };
  readonly InjectContentScript: { readonly in: { readonly tabId: number }; readonly out: boolean };
  readonly ToggleOverlay: { readonly in: { readonly tabId: number }; readonly out: boolean };
  readonly CaptureVisibleTab: {
    readonly in: { readonly windowId: number };
    readonly out: Result<string, string>;
  };
  readonly NotifyTab: {
    readonly in: {
      readonly tabId: number;
      readonly message: Exclude<BackgroundToContentMsg, { readonly kind: "ocr:toggle" }>;
    };
    readonly out: undefined;
  };
  readonly EnsureOffscreen: {
    readonly in: Record<never, never>;
    readonly out: Result<undefined, string>;
  };
  readonly RunOcrOffscreen: {
    readonly in: {
      readonly request: Extract<BackgroundToOffscreenMsg, { readonly kind: "ocr:run" }>;
    };
    readonly out: Result<Maybe<OcrResultResponse>, string>;
  };
  readonly CancelOcrOffscreen: { readonly in: { readonly jobId: JobId }; readonly out: undefined };
  readonly WarmOcrOffscreen: { readonly in: Record<never, never>; readonly out: undefined };
  readonly WriteClipboardOffscreen: {
    readonly in: { readonly text: string };
    readonly out: boolean;
  };
  readonly AppendClip: {
    readonly in: { readonly text: NonEmptyText; readonly thumb: Maybe<SafeImageDataUrl> };
    readonly out: undefined;
  };
  readonly DeleteClip: { readonly in: { readonly id: ClipId }; readonly out: undefined };
  readonly ClearClips: { readonly in: Record<never, never>; readonly out: undefined };
  readonly Reply: {
    readonly in: Reply<ContentToBackgroundResponses> | Reply<OffscreenToBackgroundResponses>;
    readonly out: undefined;
  };
}

export type BackgroundOp = OpOf<BackgroundSignature>;

export type BackgroundEffect<A> = Effect<BackgroundSignature, A>;

export function backgroundPerform<K extends keyof BackgroundSignature>(
  op: OpOf<BackgroundSignature, K>,
): BackgroundEffect<OutcomeOf<BackgroundSignature, K>> {
  return perform<BackgroundSignature, K>(op);
}
