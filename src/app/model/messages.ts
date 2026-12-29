import type { DirMode } from "../../entities/ocr";
import type { ClipId, Rect } from "../../shared/model";

/** Content -> Background 間のローカルセッション型 */
export type ContentToBgMsg =
  | { readonly type: "ocr:warm" }
  | { readonly type: "ocr:cancel"; readonly jobId?: string }
  | {
      readonly type: "ocr:capture";
      readonly jobId: string;
      readonly rect: Rect;
      readonly dpr: number;
      readonly dir: DirMode;
    }
  | { readonly type: "clipboard:write"; readonly text: string }
  | { readonly type: "clips:delete"; readonly id: ClipId }
  | { readonly type: "clips:clear" };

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
      readonly dpr: number;
      readonly dir: DirMode;
      readonly tabId: number;
    }
  | { readonly target: "offscreen"; readonly type: "clipboard:write"; readonly text: string };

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

/** Background が受信し得るメッセージの直和 */
export type BackgroundInboundMsg = ContentToBgMsg | OffscreenToBgMsg;
