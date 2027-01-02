import {
  perform,
  type OpOf,
  type OutcomeOf,
  type Effect,
  type JobId,
  type Maybe,
  type Size,
} from "../../../shared/model";
import type {
  BackgroundToContentSignature,
  Asked,
  ContentToBackgroundSignature,
  Told,
  Reply,
} from "../../../entities/messaging";

interface OwnSignature {
  readonly ReadLocalExtensionStorage: {
    readonly in: { readonly keys: readonly string[] };
    readonly out: Maybe<Record<string, unknown>>;
  };
  readonly ReadSessionExtensionStorage: {
    readonly in: { readonly key: string };
    readonly out: Maybe<Record<string, unknown>>;
  };
  readonly WriteLocalExtensionStorage: {
    readonly in: { readonly items: Record<string, unknown> };
    readonly out: undefined;
  };
  readonly WaitForAnimationFrame: {
    readonly in: { readonly withinMs: number };
    readonly out: "arrived" | "timedOut";
  };
  readonly CreateJobId: { readonly in: Record<never, never>; readonly out: JobId };
  readonly ReadViewportSize: { readonly in: Record<never, never>; readonly out: Size };
  readonly ReadNow: { readonly in: Record<never, never>; readonly out: number };
  readonly CopyText: { readonly in: { readonly text: string }; readonly out: boolean };
  readonly Sleep: {
    readonly in: { readonly ms: number; readonly scope: string };
    readonly out: "elapsed" | "cancelled";
  };
  readonly CancelSleeps: { readonly in: { readonly scope: string }; readonly out: undefined };
  readonly FocusClipSearch: { readonly in: Record<never, never>; readonly out: undefined };
  readonly BlurClipSearch: { readonly in: Record<never, never>; readonly out: undefined };
  readonly ReadReducedMotion: { readonly in: Record<never, never>; readonly out: boolean };
  readonly ScrollToClipAtCursor: {
    readonly in: { readonly behavior: "auto" | "smooth" };
    readonly out: undefined;
  };
  readonly Reply: { readonly in: Reply<BackgroundToContentSignature>; readonly out: undefined };
}

export type ContentSignature = OwnSignature &
  Asked<ContentToBackgroundSignature, "ocr:capture" | "clipboard:write"> &
  Told<
    ContentToBackgroundSignature,
    | "ocr:warm"
    | "ocr:cancel"
    | "clips:delete"
    | "clips:edit"
    | "clips:revertToExtracted"
    | "clips:clear"
  >;

export type ContentOp = OpOf<ContentSignature>;

export type ContentEffect<A> = Effect<ContentSignature, A>;

export function contentPerform<K extends keyof ContentSignature>(
  op: OpOf<ContentSignature, K>,
): ContentEffect<OutcomeOf<ContentSignature, K>> {
  return perform<ContentSignature, K>(op);
}
