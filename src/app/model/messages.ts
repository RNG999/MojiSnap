import { isDirMode, type DirMode, type OcrResultResponse } from "../../entities/ocr";
import { isFiniteNumber, isLiteral, isString } from "../../shared/lib/guard";
import {
  isCaptureScale,
  isRect,
  parseKinded,
  type CaptureScale,
  type ClipId,
  type Maybe,
  type Rect,
  type VariantGuards,
} from "../../shared/model";

/** Content -> Background 間のローカルセッション型 */
export type ContentToBgMsg =
  | { readonly kind: "ocr:warm" }
  | { readonly kind: "ocr:cancel"; readonly jobId: string }
  | {
      readonly kind: "ocr:capture";
      readonly jobId: string;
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
  | { readonly kind: "ocr:captured"; readonly jobId: string }
  | {
      readonly kind: "ocr:progress";
      readonly jobId: string;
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
  | { readonly target: "offscreen"; readonly kind: "ocr:cancel"; readonly jobId: string }
  | {
      readonly target: "offscreen";
      readonly kind: "ocr:run";
      readonly jobId: string;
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
  readonly jobId: string;
  readonly tabId: number;
  readonly status: string;
  readonly progress: number;
  readonly thumb: string;
};

export interface OffscreenToBgResponses {
  readonly "ocr:progress": { readonly ok: boolean };
}

/** Background が受信し得るメッセージの直和 */
export type BackgroundInboundMsg = ContentToBgMsg | OffscreenToBgMsg;

/*
 * A runtime message arrives as `unknown`: every listener parses it with one of the functions
 * below before acting on it. A message meant for another page, or from another build, is nothing().
 */

function isClipId(value: unknown): value is ClipId {
  return isString(value);
}

const CONTENT_TO_BG_GUARDS: VariantGuards<ContentToBgMsg> = {
  "ocr:warm": {},
  "ocr:cancel": { jobId: isString },
  "ocr:capture": { jobId: isString, rect: isRect, scale: isCaptureScale, dir: isDirMode },
  "clipboard:write": { text: isString },
  "clips:delete": { id: isClipId },
  "clips:clear": {},
};

const BG_TO_CONTENT_GUARDS: VariantGuards<BgToContentMsg> = {
  "ocr:toggle": {},
  "ocr:close": {},
  "clipboard:toggle": {},
  "ocr:captured": { jobId: isString },
  "ocr:progress": { jobId: isString, status: isString, progress: isFiniteNumber },
};

const toOffscreen = isLiteral("offscreen");

const BG_TO_OFFSCREEN_GUARDS: VariantGuards<BgToOffscreenMsg> = {
  "ocr:warm": { target: toOffscreen },
  "ocr:cancel": { target: toOffscreen, jobId: isString },
  "ocr:run": {
    target: toOffscreen,
    jobId: isString,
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
    jobId: isString,
    tabId: isFiniteNumber,
    status: isString,
    progress: isFiniteNumber,
    thumb: isString,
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
