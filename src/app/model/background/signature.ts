import type { RunningJob } from "../../../entities/ocr";
import {
  perform,
  type OpOf,
  type OutcomeOf,
  type ClipId,
  type Effect,
  type Maybe,
  type NonEmptyText,
  type Result,
  type SafeImageDataUrl,
} from "../../../shared/model";
import type {
  BackgroundToContentSignature,
  Asked,
  BackgroundToOffscreenSignature,
  Told,
  ContentToBackgroundSignature,
  OffscreenToBackgroundSignature,
  Reply,
} from "../../../entities/messaging";

export interface TabTarget {
  readonly id: number;
  readonly url: Maybe<string>;
}

interface OwnSignature {
  readonly SaveRunningJobs: {
    readonly in: { readonly jobs: readonly RunningJob[] };
    readonly out: undefined;
  };
  readonly ReadActiveTab: { readonly in: Record<never, never>; readonly out: Maybe<TabTarget> };
  readonly InjectContentScript: { readonly in: { readonly tabId: number }; readonly out: boolean };
  readonly CaptureVisibleTab: {
    readonly in: { readonly windowId: number };
    readonly out: Result<string, string>;
  };
  readonly EnsureOffscreen: {
    readonly in: Record<never, never>;
    readonly out: Result<undefined, string>;
  };
  readonly AppendClip: {
    readonly in: { readonly text: NonEmptyText; readonly thumb: Maybe<SafeImageDataUrl> };
    readonly out: undefined;
  };
  readonly DeleteClip: { readonly in: { readonly id: ClipId }; readonly out: undefined };
  readonly EditClip: {
    readonly in: { readonly id: ClipId; readonly text: string };
    readonly out: undefined;
  };
  readonly RevertClipToExtracted: { readonly in: { readonly id: ClipId }; readonly out: undefined };
  readonly ClearClips: { readonly in: Record<never, never>; readonly out: undefined };
  readonly Reply: {
    readonly in: Reply<ContentToBackgroundSignature> | Reply<OffscreenToBackgroundSignature>;
    readonly out: undefined;
  };
}

interface ToTab {
  readonly tabId: number;
}

export type BackgroundSignature = OwnSignature &
  Asked<BackgroundToOffscreenSignature, "ocr:run" | "clipboard:write"> &
  Told<BackgroundToOffscreenSignature, "ocr:cancel" | "ocr:warm"> &
  Asked<BackgroundToContentSignature, "overlay:toggle", ToTab> &
  Told<
    BackgroundToContentSignature,
    "overlay:close" | "clips:toggle" | "ocr:screenshotTaken" | "ocr:progress",
    ToTab
  >;

export type BackgroundOp = OpOf<BackgroundSignature>;

export type BackgroundEffect<A> = Effect<BackgroundSignature, A>;

export function backgroundPerform<K extends keyof BackgroundSignature>(
  op: OpOf<BackgroundSignature, K>,
): BackgroundEffect<OutcomeOf<BackgroundSignature, K>> {
  return perform<BackgroundSignature, K>(op);
}
