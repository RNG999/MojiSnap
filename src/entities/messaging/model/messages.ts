import {
  isDirMode,
  isOcrResultResponse,
  type DirMode,
  type OcrResultResponse,
} from "../../ocr/@x/messaging";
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
  type KindGuards,
  type Kinded,
  type OutcomesOf,
} from "../../../shared/model";

/** Content -> Background 間のローカルセッション型 */
export type ContentToBackgroundMsg =
  | { readonly kind: "ocr:warm" }
  | { readonly kind: "ocr:cancel"; readonly jobId: JobId }
  | {
      readonly kind: "ocr:capture";
      readonly jobId: JobId;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly dir: DirMode;
    }
  | { readonly kind: "clipboard:write"; readonly text: string }
  | { readonly kind: "clips:delete"; readonly id: ClipId }
  | { readonly kind: "clips:clear" };

/** For each kind of message, what is to be done with the function that sends its response. */
export type Replying<Msg extends Kinded, Responses extends OutcomesOf<Msg>, R> = {
  readonly [K in Msg["kind"]]: (reply: (response: Responses[K]) => void) => R;
};

export interface ContentToBackgroundResponses {
  readonly "ocr:warm": { readonly ok: boolean };
  readonly "ocr:cancel": { readonly ok: boolean; readonly cancelledCount: number };
  readonly "ocr:capture": OcrResultResponse;
  readonly "clipboard:write": { readonly ok: boolean };
  readonly "clips:delete": { readonly ok: boolean };
  readonly "clips:clear": { readonly ok: boolean };
}

/** Background -> Content 間のローカルセッション型 */
export type BackgroundToContentMsg =
  | { readonly kind: "ocr:toggle" }
  | { readonly kind: "ocr:close" }
  | { readonly kind: "clipboard:toggle" }
  | { readonly kind: "ocr:captured"; readonly jobId: JobId }
  | {
      readonly kind: "ocr:progress";
      readonly jobId: JobId;
      readonly status: string;
      readonly progress: number;
    };

export interface BackgroundToContentResponses {
  readonly "ocr:toggle": { readonly ok: boolean; readonly open: boolean };
  readonly "ocr:close": { readonly ok: boolean };
  readonly "clipboard:toggle": { readonly ok: boolean };
  readonly "ocr:captured": { readonly ok: boolean };
  readonly "ocr:progress": { readonly ok: boolean };
}

/** Background -> Offscreen 間のローカルセッション型（target: "offscreen" 必須） */
export type BackgroundToOffscreenMsg =
  | { readonly target: "offscreen"; readonly kind: "ocr:warm" }
  | { readonly target: "offscreen"; readonly kind: "ocr:cancel"; readonly jobId: JobId }
  | {
      readonly target: "offscreen";
      readonly kind: "ocr:run";
      readonly jobId: JobId;
      readonly dataUrl: string;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly dir: DirMode;
      readonly tabId: number;
    }
  | { readonly target: "offscreen"; readonly kind: "clipboard:write"; readonly text: string };

export interface BackgroundToOffscreenResponses {
  readonly "ocr:warm": { readonly ok: boolean };
  readonly "ocr:cancel": { readonly ok: boolean };
  readonly "ocr:run": OcrResultResponse;
  readonly "clipboard:write": { readonly ok: boolean };
}

/** Offscreen -> Background 間のローカルセッション型（target: "background" 必須） */
export type OffscreenToBackgroundMsg = {
  readonly target: "background";
  readonly kind: "ocr:progress";
  readonly jobId: JobId;
  readonly tabId: number;
  readonly status: string;
  readonly progress: number;
  readonly thumb: Maybe<SafeImageDataUrl>;
};

export interface OffscreenToBackgroundResponses {
  readonly "ocr:progress": { readonly ok: boolean };
}

/*
 * A runtime message arrives as `unknown`: every listener parses it with one of the functions
 * below before acting on it. A message meant for another page, or from another build, is nothing().
 */

const CONTENT_TO_BG_GUARDS: KindGuards<ContentToBackgroundMsg> = {
  "ocr:warm": {},
  "ocr:cancel": { jobId: isJobId },
  "ocr:capture": { jobId: isJobId, rect: isRect, scale: isCaptureScale, dir: isDirMode },
  "clipboard:write": { text: isString },
  "clips:delete": { id: isClipId },
  "clips:clear": {},
};

const BG_TO_CONTENT_GUARDS: KindGuards<BackgroundToContentMsg> = {
  "ocr:toggle": {},
  "ocr:close": {},
  "clipboard:toggle": {},
  "ocr:captured": { jobId: isJobId },
  "ocr:progress": { jobId: isJobId, status: isString, progress: isFiniteNumber },
};

const toOffscreen = isLiteral("offscreen");

const BG_TO_OFFSCREEN_GUARDS: KindGuards<BackgroundToOffscreenMsg> = {
  "ocr:warm": { target: toOffscreen },
  "ocr:cancel": { target: toOffscreen, jobId: isJobId },
  "ocr:run": {
    target: toOffscreen,
    jobId: isJobId,
    dataUrl: isString,
    rect: isRect,
    scale: isCaptureScale,
    dir: isDirMode,
    tabId: isFiniteNumber,
  },
  "clipboard:write": { target: toOffscreen, text: isString },
};

const OFFSCREEN_TO_BG_GUARDS: KindGuards<OffscreenToBackgroundMsg> = {
  "ocr:progress": {
    target: isLiteral("background"),
    jobId: isJobId,
    tabId: isFiniteNumber,
    status: isString,
    progress: isFiniteNumber,
    thumb: isMaybeOf(isSafeImageDataUrl),
  },
};

export function parseContentToBackgroundMsg(raw: unknown): Maybe<ContentToBackgroundMsg> {
  return parseKind(raw, CONTENT_TO_BG_GUARDS);
}

export function parseBackgroundToContentMsg(raw: unknown): Maybe<BackgroundToContentMsg> {
  return parseKind(raw, BG_TO_CONTENT_GUARDS);
}

export function parseBackgroundToOffscreenMsg(raw: unknown): Maybe<BackgroundToOffscreenMsg> {
  return parseKind(raw, BG_TO_OFFSCREEN_GUARDS);
}

export function parseOffscreenToBackgroundMsg(raw: unknown): Maybe<OffscreenToBackgroundMsg> {
  return parseKind(raw, OFFSCREEN_TO_BG_GUARDS);
}

/** The responses of a channel are the outcomes of its messages: one for each kind. */
type ResponseGuards<Msg extends Kinded, Responses extends OutcomesOf<Msg>> = {
  readonly [K in Msg["kind"]]: (value: unknown) => value is Responses[K];
};

const isAck = isRecordOf<{ readonly ok: boolean }>({ ok: isBoolean });

const CONTENT_TO_BG_RESPONSE_GUARDS: ResponseGuards<
  ContentToBackgroundMsg,
  ContentToBackgroundResponses
> = {
  "ocr:warm": isAck,
  "ocr:cancel": isRecordOf({ ok: isBoolean, cancelledCount: isFiniteNumber }),
  "ocr:capture": isOcrResultResponse,
  "clipboard:write": isAck,
  "clips:delete": isAck,
  "clips:clear": isAck,
};

const BG_TO_CONTENT_RESPONSE_GUARDS: ResponseGuards<
  BackgroundToContentMsg,
  BackgroundToContentResponses
> = {
  "ocr:toggle": isRecordOf({ ok: isBoolean, open: isBoolean }),
  "ocr:close": isAck,
  "clipboard:toggle": isAck,
  "ocr:captured": isAck,
  "ocr:progress": isAck,
};

const BG_TO_OFFSCREEN_RESPONSE_GUARDS: ResponseGuards<
  BackgroundToOffscreenMsg,
  BackgroundToOffscreenResponses
> = {
  "ocr:warm": isAck,
  "ocr:cancel": isAck,
  "ocr:run": isOcrResultResponse,
  "clipboard:write": isAck,
};

const OFFSCREEN_TO_BG_RESPONSE_GUARDS: ResponseGuards<
  OffscreenToBackgroundMsg,
  OffscreenToBackgroundResponses
> = {
  "ocr:progress": isAck,
};

function parseResponse<
  Msg extends Kinded,
  Responses extends OutcomesOf<Msg>,
  K extends Msg["kind"],
>(guards: ResponseGuards<Msg, Responses>, kind: K, raw: unknown): Maybe<Responses[K]> {
  return guards[kind](raw) ? just(raw) : nothing();
}

export function parseContentToBackgroundResponse<K extends keyof ContentToBackgroundResponses>(
  kind: K,
  raw: unknown,
): Maybe<ContentToBackgroundResponses[K]> {
  return parseResponse<ContentToBackgroundMsg, ContentToBackgroundResponses, K>(
    CONTENT_TO_BG_RESPONSE_GUARDS,
    kind,
    raw,
  );
}

export function parseBackgroundToContentResponse<K extends keyof BackgroundToContentResponses>(
  kind: K,
  raw: unknown,
): Maybe<BackgroundToContentResponses[K]> {
  return parseResponse<BackgroundToContentMsg, BackgroundToContentResponses, K>(
    BG_TO_CONTENT_RESPONSE_GUARDS,
    kind,
    raw,
  );
}

export function parseBackgroundToOffscreenResponse<K extends keyof BackgroundToOffscreenResponses>(
  kind: K,
  raw: unknown,
): Maybe<BackgroundToOffscreenResponses[K]> {
  return parseResponse<BackgroundToOffscreenMsg, BackgroundToOffscreenResponses, K>(
    BG_TO_OFFSCREEN_RESPONSE_GUARDS,
    kind,
    raw,
  );
}

export function parseOffscreenToBackgroundResponse<K extends keyof OffscreenToBackgroundResponses>(
  kind: K,
  raw: unknown,
): Maybe<OffscreenToBackgroundResponses[K]> {
  return parseResponse<OffscreenToBackgroundMsg, OffscreenToBackgroundResponses, K>(
    OFFSCREEN_TO_BG_RESPONSE_GUARDS,
    kind,
    raw,
  );
}
