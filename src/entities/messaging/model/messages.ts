import { isWritingMode, isOcrReply, type WritingMode, type OcrReply } from "../../ocr/@x/messaging";
import { isBoolean, isFiniteNumber, isLiteral, isString } from "../../../shared/lib/guard";
import {
  isCaptureScale,
  isClipId,
  isJobId,
  isRect,
  isMaybeOf,
  isSafeImageDataUrl,
  isRecordOf,
  just,
  nothing,
  parseKind,
  type CaptureScale,
  type ClipId,
  type JobId,
  type Maybe,
  type Rect,
  type SafeImageDataUrl,
  type SenderFrom,
  type KindGuards,
  type OpOf,
  type OutcomeOf,
  type SignatureOf,
  type Result,
} from "../../../shared/model";

interface Ack {
  readonly ok: boolean;
}

/*
 * A channel's signature: for each kind of message, what it carries (`in`) and what its receiver
 * responds with (`out`).
 */

export interface ContentToBackgroundSignature {
  readonly "ocr:warm": { readonly in: Record<never, never>; readonly out: Ack };
  readonly "ocr:cancel": {
    readonly in: { readonly jobId: JobId };
    readonly out: { readonly ok: boolean; readonly cancelledCount: number };
  };
  readonly "ocr:capture": {
    readonly in: {
      readonly jobId: JobId;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly writingMode: WritingMode;
    };
    readonly out: OcrReply;
  };
  readonly "clipboard:write": { readonly in: { readonly text: string }; readonly out: Ack };
  readonly "clips:delete": { readonly in: { readonly id: ClipId }; readonly out: Ack };
  readonly "clips:edit": {
    readonly in: { readonly id: ClipId; readonly text: string };
    readonly out: Ack;
  };
  readonly "clips:revertToExtracted": { readonly in: { readonly id: ClipId }; readonly out: Ack };
  readonly "clips:clear": { readonly in: Record<never, never>; readonly out: Ack };
}

export type ContentToBackgroundRequest = OpOf<ContentToBackgroundSignature>;

export interface BackgroundToContentSignature {
  readonly "overlay:toggle": {
    readonly in: Record<never, never>;
    readonly out: { readonly ok: boolean; readonly open: boolean };
  };
  readonly "overlay:close": { readonly in: Record<never, never>; readonly out: Ack };
  readonly "clips:toggle": { readonly in: Record<never, never>; readonly out: Ack };
  readonly "ocr:screenshotTaken": { readonly in: { readonly jobId: JobId }; readonly out: Ack };
  readonly "ocr:progress": {
    readonly in: { readonly jobId: JobId; readonly status: string; readonly progress: number };
    readonly out: Ack;
  };
}

export type BackgroundToContentRequest = OpOf<BackgroundToContentSignature>;

interface ToOffscreen {
  readonly target: "offscreen";
}

export interface BackgroundToOffscreenSignature {
  readonly "ocr:warm": { readonly in: ToOffscreen; readonly out: Ack };
  readonly "ocr:cancel": {
    readonly in: ToOffscreen & { readonly jobId: JobId };
    readonly out: Ack;
  };
  readonly "ocr:run": {
    readonly in: ToOffscreen & {
      readonly jobId: JobId;
      readonly dataUrl: string;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly writingMode: WritingMode;
      readonly tabId: number;
    };
    readonly out: OcrReply;
  };
  readonly "clipboard:write": {
    readonly in: ToOffscreen & { readonly text: string };
    readonly out: Ack;
  };
}

export type BackgroundToOffscreenRequest = OpOf<BackgroundToOffscreenSignature>;

export interface OffscreenToBackgroundSignature {
  readonly "ocr:progress": {
    readonly in: {
      readonly target: "background";
      readonly jobId: JobId;
      readonly tabId: number;
      readonly status: string;
      readonly progress: number;
      readonly thumb: Maybe<SafeImageDataUrl>;
    };
    readonly out: Ack;
  };
}

export type OffscreenToBackgroundRequest = OpOf<OffscreenToBackgroundSignature>;

type JobKind<S> = {
  readonly [K in keyof S & string]: S[K] extends {
    readonly in: { readonly jobId: JobId };
    readonly out: OcrReply;
  }
    ? K
    : never;
}[keyof S & string];

const channelMade: unique symbol = Symbol("channel");

interface ChannelTables<S extends SignatureOf<S>, From extends keyof SenderFrom> {
  /** Where its messages come from; receiving one takes a sender checked to be that. */
  readonly from: From;
  readonly requests: KindGuards<OpOf<S>>;
  readonly responses: {
    readonly [K in keyof S & string]: (raw: unknown) => raw is OutcomeOf<S, K>;
  };
  /** The kinds that come with the number of their job, which then numbers the call. */
  readonly jobKinds: readonly JobKind<S>[];
}

/** Why a message did not go out; `contextInvalidated` when the extension was reloaded under the page. */
export interface SendFailure {
  readonly message: string;
  readonly contextInvalidated: boolean;
}

/**
 * The messages of kinds `K` as operations of their sender, which waits for the response:
 * `nothing()` when what came back is not the response. `To` is what else says where it goes.
 */
export type Asked<S extends SignatureOf<S>, K extends keyof S & string, To = unknown> = {
  readonly [P in K]: {
    readonly in: S[P]["in"] & To;
    readonly out: Result<Maybe<OutcomeOf<S, P>>, SendFailure>;
  };
};

/** The messages of kinds `K` as operations of their sender, which does not wait for a response. */
export type Told<S extends SignatureOf<S>, K extends keyof S & string, To = unknown> = {
  readonly [P in K]: { readonly in: S[P]["in"] & To; readonly out: undefined };
};

/**
 * A channel as a value: what tells its messages and their responses from anything else. It stands
 * for its signature the way a type representation stands for its type (Cheney & Hinze,
 * "First-Class Phantom Types", 2003, section 2.1: `equal :: Rep τ → τ → τ → Bool`), so a function
 * given one takes its signature from it. Only `createChannel` makes one.
 */
export interface Channel<
  S extends SignatureOf<S>,
  From extends keyof SenderFrom = keyof SenderFrom,
> extends ChannelTables<S, From> {
  readonly [channelMade]: true;
}

function createChannel<S extends SignatureOf<S>, From extends keyof SenderFrom>(
  tables: ChannelTables<S, From>,
): Channel<S, From> {
  return { ...tables, [channelMade]: true };
}

const isAck = isRecordOf<Ack>({ ok: isBoolean });
const toOffscreen = isLiteral("offscreen");

export const contentToBackground = createChannel<ContentToBackgroundSignature, "extension">({
  from: "extension",
  requests: {
    "ocr:warm": {},
    "ocr:cancel": { jobId: isJobId },
    "ocr:capture": {
      jobId: isJobId,
      rect: isRect,
      scale: isCaptureScale,
      writingMode: isWritingMode,
    },
    "clipboard:write": { text: isString },
    "clips:delete": { id: isClipId },
    "clips:edit": { id: isClipId, text: isString },
    "clips:revertToExtracted": { id: isClipId },
    "clips:clear": {},
  },
  responses: {
    "ocr:warm": isAck,
    "ocr:cancel": isRecordOf({ ok: isBoolean, cancelledCount: isFiniteNumber }),
    "ocr:capture": isOcrReply,
    "clipboard:write": isAck,
    "clips:delete": isAck,
    "clips:edit": isAck,
    "clips:revertToExtracted": isAck,
    "clips:clear": isAck,
  },
  jobKinds: ["ocr:capture"],
});

export const backgroundToContent = createChannel<BackgroundToContentSignature, "extension">({
  from: "extension",
  requests: {
    "overlay:toggle": {},
    "overlay:close": {},
    "clips:toggle": {},
    "ocr:screenshotTaken": { jobId: isJobId },
    "ocr:progress": { jobId: isJobId, status: isString, progress: isFiniteNumber },
  },
  responses: {
    "overlay:toggle": isRecordOf({ ok: isBoolean, open: isBoolean }),
    "overlay:close": isAck,
    "clips:toggle": isAck,
    "ocr:screenshotTaken": isAck,
    "ocr:progress": isAck,
  },
  jobKinds: [],
});

export const backgroundToOffscreen = createChannel<BackgroundToOffscreenSignature, "extension">({
  from: "extension",
  requests: {
    "ocr:warm": { target: toOffscreen },
    "ocr:cancel": { target: toOffscreen, jobId: isJobId },
    "ocr:run": {
      target: toOffscreen,
      jobId: isJobId,
      dataUrl: isString,
      rect: isRect,
      scale: isCaptureScale,
      writingMode: isWritingMode,
      tabId: isFiniteNumber,
    },
    "clipboard:write": { target: toOffscreen, text: isString },
  },
  responses: {
    "ocr:warm": isAck,
    "ocr:cancel": isAck,
    "ocr:run": isOcrReply,
    "clipboard:write": isAck,
  },
  jobKinds: ["ocr:run"],
});

export const offscreenToBackground = createChannel<OffscreenToBackgroundSignature, "offscreen">({
  from: "offscreen",
  requests: {
    "ocr:progress": {
      target: isLiteral("background"),
      jobId: isJobId,
      tabId: isFiniteNumber,
      status: isString,
      progress: isFiniteNumber,
      thumb: isMaybeOf(isSafeImageDataUrl),
    },
  },
  responses: { "ocr:progress": isAck },
  jobKinds: [],
});

export function parseRequest<S extends SignatureOf<S>>(
  channel: Channel<S>,
  raw: unknown,
): Maybe<OpOf<S>> {
  return parseKind<OpOf<S>>(raw, channel.requests);
}

export function parseResponse<S extends SignatureOf<S>, K extends keyof S & string>(
  channel: Channel<S>,
  kind: K,
  raw: unknown,
): Maybe<OutcomeOf<S, K>> {
  return channel.responses[kind](raw) ? just(raw) : nothing();
}
