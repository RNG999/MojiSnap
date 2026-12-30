import {
  isDirMode,
  isOcrResultResponse,
  type DirMode,
  type OcrResultResponse,
} from "../../entities/ocr";
import { isBoolean, isFiniteNumber, isLiteral, isString } from "../../shared/lib/guard";
import {
  isCaptureScale,
  isJobId,
  isRect,
  isMaybeOf,
  isSafeImageDataUrl,
  isRecordOf,
  just,
  nothing,
  parseKinded,
  type CaptureScale,
  type ClipId,
  type JobId,
  type Maybe,
  type Rect,
  type SafeImageDataUrl,
  type VariantGuards,
} from "../../shared/model";

/** Content -> Background 間のローカルセッション型 */
export type ContentToBgMsg =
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

export interface ContentToBgResponses {
  readonly "ocr:warm": { readonly ok: boolean };
  readonly "ocr:cancel": { readonly ok: boolean; readonly cancelledCount: number };
  readonly "ocr:capture": OcrResultResponse;
  readonly "clipboard:write": { readonly ok: boolean };
  readonly "clips:delete": { readonly ok: boolean };
  readonly "clips:clear": { readonly ok: boolean };
}

/** Background -> Content 間のローカルセッション型 */
export type BgToContentMsg =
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

export interface BgToContentResponses {
  readonly "ocr:toggle": { readonly ok: boolean; readonly open: boolean };
  readonly "ocr:close": { readonly ok: boolean };
  readonly "clipboard:toggle": { readonly ok: boolean };
  readonly "ocr:captured": { readonly ok: boolean };
  readonly "ocr:progress": { readonly ok: boolean };
}

/** Background -> Offscreen 間のローカルセッション型（target: "offscreen" 必須） */
export type BgToOffscreenMsg =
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

export interface BgToOffscreenResponses {
  readonly "ocr:warm": { readonly ok: boolean };
  readonly "ocr:cancel": { readonly ok: boolean };
  readonly "ocr:run": OcrResultResponse;
  readonly "clipboard:write": { readonly ok: boolean };
}

/** Offscreen -> Background 間のローカルセッション型（target: "background" 必須） */
export type OffscreenToBgMsg = {
  readonly target: "background";
  readonly kind: "ocr:progress";
  readonly jobId: JobId;
  readonly tabId: number;
  readonly status: string;
  readonly progress: number;
  readonly thumb: Maybe<SafeImageDataUrl>;
};

export interface OffscreenToBgResponses {
  readonly "ocr:progress": { readonly ok: boolean };
}

/*
 * A runtime message arrives as `unknown`: every listener parses it with one of the functions
 * below before acting on it. A message meant for another page, or from another build, is nothing().
 */

function isClipId(value: unknown): value is ClipId {
  return isString(value);
}

const CONTENT_TO_BG_GUARDS: VariantGuards<ContentToBgMsg> = {
  "ocr:warm": {},
  "ocr:cancel": { jobId: isJobId },
  "ocr:capture": { jobId: isJobId, rect: isRect, scale: isCaptureScale, dir: isDirMode },
  "clipboard:write": { text: isString },
  "clips:delete": { id: isClipId },
  "clips:clear": {},
};

const BG_TO_CONTENT_GUARDS: VariantGuards<BgToContentMsg> = {
  "ocr:toggle": {},
  "ocr:close": {},
  "clipboard:toggle": {},
  "ocr:captured": { jobId: isJobId },
  "ocr:progress": { jobId: isJobId, status: isString, progress: isFiniteNumber },
};

const toOffscreen = isLiteral("offscreen");

const BG_TO_OFFSCREEN_GUARDS: VariantGuards<BgToOffscreenMsg> = {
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

const OFFSCREEN_TO_BG_GUARDS: VariantGuards<OffscreenToBgMsg> = {
  "ocr:progress": {
    target: isLiteral("background"),
    jobId: isJobId,
    tabId: isFiniteNumber,
    status: isString,
    progress: isFiniteNumber,
    thumb: isMaybeOf(isSafeImageDataUrl),
  },
};

export function parseContentToBgMsg(raw: unknown): Maybe<ContentToBgMsg> {
  return parseKinded(raw, CONTENT_TO_BG_GUARDS);
}

export function parseBgToContentMsg(raw: unknown): Maybe<BgToContentMsg> {
  return parseKinded(raw, BG_TO_CONTENT_GUARDS);
}

export function parseBgToOffscreenMsg(raw: unknown): Maybe<BgToOffscreenMsg> {
  return parseKinded(raw, BG_TO_OFFSCREEN_GUARDS);
}

export function parseOffscreenToBgMsg(raw: unknown): Maybe<OffscreenToBgMsg> {
  return parseKinded(raw, OFFSCREEN_TO_BG_GUARDS);
}

/*
 * A response arrives as `unknown` too: no listener may have answered (undefined), or another build
 * may have. The sender parses it with the guard of the message's kind before reading it.
 */

type ResponseGuards<R> = { readonly [K in keyof R]: (value: unknown) => value is R[K] };

const isAck = isRecordOf<{ readonly ok: boolean }>({ ok: isBoolean });

const CONTENT_TO_BG_RESPONSE_GUARDS: ResponseGuards<ContentToBgResponses> = {
  "ocr:warm": isAck,
  "ocr:cancel": isRecordOf({ ok: isBoolean, cancelledCount: isFiniteNumber }),
  "ocr:capture": isOcrResultResponse,
  "clipboard:write": isAck,
  "clips:delete": isAck,
  "clips:clear": isAck,
};

const BG_TO_CONTENT_RESPONSE_GUARDS: ResponseGuards<BgToContentResponses> = {
  "ocr:toggle": isRecordOf({ ok: isBoolean, open: isBoolean }),
  "ocr:close": isAck,
  "clipboard:toggle": isAck,
  "ocr:captured": isAck,
  "ocr:progress": isAck,
};

const BG_TO_OFFSCREEN_RESPONSE_GUARDS: ResponseGuards<BgToOffscreenResponses> = {
  "ocr:warm": isAck,
  "ocr:cancel": isAck,
  "ocr:run": isOcrResultResponse,
  "clipboard:write": isAck,
};

const OFFSCREEN_TO_BG_RESPONSE_GUARDS: ResponseGuards<OffscreenToBgResponses> = {
  "ocr:progress": isAck,
};

function parseResponse<R, K extends keyof R>(
  guards: ResponseGuards<R>,
  kind: K,
  raw: unknown,
): Maybe<R[K]> {
  return guards[kind](raw) ? just(raw) : nothing();
}

export function parseContentToBgResponse<K extends keyof ContentToBgResponses>(
  kind: K,
  raw: unknown,
): Maybe<ContentToBgResponses[K]> {
  return parseResponse(CONTENT_TO_BG_RESPONSE_GUARDS, kind, raw);
}

export function parseBgToContentResponse<K extends keyof BgToContentResponses>(
  kind: K,
  raw: unknown,
): Maybe<BgToContentResponses[K]> {
  return parseResponse(BG_TO_CONTENT_RESPONSE_GUARDS, kind, raw);
}

export function parseBgToOffscreenResponse<K extends keyof BgToOffscreenResponses>(
  kind: K,
  raw: unknown,
): Maybe<BgToOffscreenResponses[K]> {
  return parseResponse(BG_TO_OFFSCREEN_RESPONSE_GUARDS, kind, raw);
}

export function parseOffscreenToBgResponse<K extends keyof OffscreenToBgResponses>(
  kind: K,
  raw: unknown,
): Maybe<OffscreenToBgResponses[K]> {
  return parseResponse(OFFSCREEN_TO_BG_RESPONSE_GUARDS, kind, raw);
}
