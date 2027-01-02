import type { Maybe, OpOf, PerformedAs } from "../../../shared/model";
import type { WritingMode } from "../../../entities/ocr";
import type { ClipId, JobId, Rect } from "../../../shared/model";
import type { ContentMsg } from "./msg";
import type { ContentSignature } from "./signature";

interface OwnCmdSignature {
  readonly HydrateStorage: { readonly in: Record<never, never>; readonly out: Maybe<ContentMsg> };
  readonly WaitForRepaintWithoutExtensionUi: {
    readonly in: { readonly rect: Rect; readonly overlapsToast: boolean };
    readonly out: Maybe<ContentMsg>;
  };
  readonly CaptureAndRunOcr: {
    readonly in: { readonly jobId: JobId; readonly rect: Rect; readonly writingMode: WritingMode };
    readonly out: Maybe<ContentMsg>;
  };
  readonly CopyTextFallback: {
    readonly in: { readonly jobId: JobId; readonly text: string };
    readonly out: Maybe<ContentMsg>;
  };
  readonly CopyClip: {
    readonly in: { readonly id: ClipId; readonly text: string };
    readonly out: Maybe<ContentMsg>;
  };
  readonly CopySelectedClips: {
    readonly in: { readonly text: string };
    readonly out: Maybe<ContentMsg>;
  };
  readonly ScrollToClipAtCursorAfter: {
    readonly in: { readonly delayMs: number };
    readonly out: Maybe<ContentMsg>;
  };
  readonly WatchClock: {
    readonly in: { readonly afterMs: number };
    readonly out: Maybe<ContentMsg>;
  };
  readonly DispatchAfter: {
    readonly in: { readonly delayMs: number; readonly scope: string; readonly msg: ContentMsg };
    readonly out: Maybe<ContentMsg>;
  };
}

/** What `update` asks for: each command gives the message its program ends with, if any. */
export type ContentCmdSignature = OwnCmdSignature &
  PerformedAs<
    ContentSignature,
    | "Reply"
    | "BlurClipSearch"
    | "CancelSleeps"
    | "FocusClipSearch"
    | "ocr:warm"
    | "ocr:cancel"
    | "clips:delete"
    | "clips:edit"
    | "clips:revertToExtracted"
    | "clips:clear"
    | "WriteLocalExtensionStorage",
    Maybe<ContentMsg>
  >;

export type ContentCmd = OpOf<ContentCmdSignature>;
