import type { DirMode, OcrResultResponse } from "../../entities/ocr";
import type { CaptureScale, ClipId, Rect } from "../../shared/model";

/** Content -> Background 間のローカルセッション型 */
export type ContentToBgMsg =
  | { readonly type: "ocr:warm" }
  | { readonly type: "ocr:cancel"; readonly jobId?: string }
  | {
      readonly type: "ocr:capture";
      readonly jobId: string;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly dir: DirMode;
    }
  | { readonly type: "clipboard:write"; readonly text: string }
  | { readonly type: "clips:delete"; readonly id: ClipId }
  | { readonly type: "clips:clear" };

export interface ContentToBgResponses {
  readonly "ocr:warm": { readonly ok: boolean };
  readonly "ocr:cancel": { readonly ok: boolean; readonly cancelledCount: number };
  readonly "ocr:capture": OcrResultResponse;
  readonly "clipboard:write": { readonly ok?: boolean; readonly error?: string };
  readonly "clips:delete": { readonly ok: boolean };
  readonly "clips:clear": { readonly ok: boolean };
}

/** Background -> Content 間のローカルセッション型 */
export type BgToContentMsg =
  | { readonly type: "ocr:toggle" }
  | { readonly type: "ocr:close" }
  | { readonly type: "clipboard:toggle" }
  | { readonly type: "ocr:captured"; readonly jobId: string }
  | {
      readonly type: "ocr:progress";
      readonly jobId: string;
      readonly status: string;
      readonly progress: number;
    };

export interface BgToContentResponses {
  readonly "ocr:toggle": { readonly ok: boolean; readonly open?: boolean };
  readonly "ocr:close": { readonly ok: boolean };
  readonly "clipboard:toggle": { readonly ok: boolean };
  readonly "ocr:captured": { readonly ok: boolean };
  readonly "ocr:progress": { readonly ok: boolean };
}

/** Background -> Offscreen 間のローカルセッション型（target: "offscreen" 必須） */
export type BgToOffscreenMsg =
  | { readonly target: "offscreen"; readonly type: "ocr:warm" }
  | { readonly target: "offscreen"; readonly type: "ocr:cancel"; readonly jobId: string }
  | {
      readonly target: "offscreen";
      readonly type: "ocr:run";
      readonly jobId: string;
      readonly dataUrl: string;
      readonly rect: Rect;
      readonly scale: CaptureScale;
      readonly dir: DirMode;
      readonly tabId: number;
    }
  | { readonly target: "offscreen"; readonly type: "clipboard:write"; readonly text: string };

export interface BgToOffscreenResponses {
  readonly "ocr:warm": { readonly ok: boolean };
  readonly "ocr:cancel": { readonly ok: boolean };
  readonly "ocr:run": OcrResultResponse;
  readonly "clipboard:write": { readonly ok?: boolean };
}

/** Offscreen -> Background 間のローカルセッション型（target: "background" 必須） */
export type OffscreenToBgMsg = {
  readonly target: "background";
  readonly type: "ocr:progress";
  readonly jobId: string;
  readonly tabId: number;
  readonly status: string;
  readonly progress: number;
  readonly thumb?: string;
};

export interface OffscreenToBgResponses {
  readonly "ocr:progress": { readonly ok: boolean };
}

/** Background が受信し得るメッセージの直和 */
export type BackgroundInboundMsg = ContentToBgMsg | OffscreenToBgMsg;
