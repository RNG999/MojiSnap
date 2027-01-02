import type { BackgroundMsg } from "./msg";
import type { CallNo } from "../../../entities/messaging";
import type { WritingMode, OcrReply } from "../../../entities/ocr";
import type {
  CaptureScale,
  JobId,
  Maybe,
  OpOf,
  PerformedAs,
  NonEmptyText,
  NonEmptyRect,
  SafeImageDataUrl,
} from "../../../shared/model";
import type { BackgroundSignature, TabTarget } from "./signature";

interface OwnCmdSignature {
  readonly RunCaptureFlow: {
    readonly in: {
      readonly jobId: JobId;
      readonly tabId: number;
      readonly windowId: number;
      readonly rect: NonEmptyRect;
      readonly scale: CaptureScale;
      readonly writingMode: WritingMode;
    };
    readonly out: Maybe<BackgroundMsg>;
  };
  readonly ReplyCapture: {
    readonly in: {
      readonly jobId: JobId;
      readonly response: OcrReply;
      readonly clip: Maybe<{
        readonly text: NonEmptyText;
        readonly thumb: Maybe<SafeImageDataUrl>;
      }>;
    };
    readonly out: Maybe<BackgroundMsg>;
  };
  readonly ToggleOverlay: {
    readonly in: { readonly tab: Maybe<TabTarget>; readonly overlayTabId: Maybe<number> };
    readonly out: Maybe<BackgroundMsg>;
  };
  readonly ToggleClipPanel: {
    readonly in: { readonly tab: Maybe<TabTarget> };
    readonly out: Maybe<BackgroundMsg>;
  };
  readonly WarmOcrEngine: { readonly in: Record<never, never>; readonly out: Maybe<BackgroundMsg> };
  readonly WriteClipboard: {
    readonly in: { readonly callNo: CallNo<{ readonly ok: boolean }>; readonly text: string };
    readonly out: Maybe<BackgroundMsg>;
  };
}

/** What `update` asks for: each command gives the message its program ends with, if any. */
export type BackgroundCmdSignature = OwnCmdSignature &
  PerformedAs<
    BackgroundSignature,
    | "Reply"
    | "ocr:cancel"
    | "ClearClips"
    | "DeleteClip"
    | "EditClip"
    | "RevertClipToExtracted"
    | "ocr:progress"
    | "SaveRunningJobs",
    Maybe<BackgroundMsg>
  >;

export type BackgroundCmd = OpOf<BackgroundCmdSignature>;
