import type { OcrResultResponse, RunningJob } from "../../../entities/ocr";
import {
  perform,
  type ClipId,
  type Effect,
  type JobId,
  type Maybe,
  type NonEmptyText,
  type Result,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type { BackgroundToContentMsg, BackgroundToOffscreenMsg } from "../../../entities/messaging";

export interface TabTarget {
  readonly id: number;
  readonly url: Maybe<string>;
}

export type BackgroundOp =
  | { readonly kind: "SaveRunningJobs"; readonly jobs: readonly RunningJob[] }
  | { readonly kind: "ReadActiveTab" }
  | { readonly kind: "InjectContentScript"; readonly tabId: number }
  | { readonly kind: "ToggleOverlay"; readonly tabId: number }
  | { readonly kind: "CaptureVisibleTab"; readonly windowId: number }
  | {
      readonly kind: "NotifyTab";
      readonly tabId: number;
      readonly message: Exclude<BackgroundToContentMsg, { readonly kind: "ocr:toggle" }>;
    }
  | { readonly kind: "EnsureOffscreen" }
  | {
      readonly kind: "RunOcrOffscreen";
      readonly request: Extract<BackgroundToOffscreenMsg, { readonly kind: "ocr:run" }>;
    }
  | { readonly kind: "CancelOcrOffscreen"; readonly jobId: JobId }
  | { readonly kind: "WarmOcrOffscreen" }
  | { readonly kind: "WriteClipboardOffscreen"; readonly text: string }
  | {
      readonly kind: "AppendClip";
      readonly text: NonEmptyText;
      readonly thumb: Maybe<SafeImageDataUrl>;
    }
  | { readonly kind: "DeleteClip"; readonly id: ClipId }
  | { readonly kind: "ClearClips" }
  | {
      readonly kind: "SendCaptureReply";
      readonly jobId: JobId;
      readonly response: OcrResultResponse;
    }
  | { readonly kind: "SendCopyReply"; readonly requestId: string; readonly ok: boolean };

export interface BackgroundOutcomes {
  readonly SaveRunningJobs: undefined;
  readonly ReadActiveTab: Maybe<TabTarget>;
  readonly InjectContentScript: boolean;
  readonly ToggleOverlay: boolean;
  readonly CaptureVisibleTab: Result<string, string>;
  readonly NotifyTab: undefined;
  readonly EnsureOffscreen: Result<undefined, string>;
  readonly RunOcrOffscreen: Result<Maybe<OcrResultResponse>, string>;
  readonly CancelOcrOffscreen: undefined;
  readonly WarmOcrOffscreen: undefined;
  readonly WriteClipboardOffscreen: boolean;
  readonly AppendClip: undefined;
  readonly DeleteClip: undefined;
  readonly ClearClips: undefined;
  readonly SendCaptureReply: undefined;
  readonly SendCopyReply: undefined;
}

export type BackgroundEffect<A> = Effect<BackgroundOp, BackgroundOutcomes, A>;

export function backgroundPerform<O extends BackgroundOp>(
  op: O,
): BackgroundEffect<BackgroundOutcomes[O["kind"]]> {
  return perform<BackgroundOp, BackgroundOutcomes, O>(op);
}
