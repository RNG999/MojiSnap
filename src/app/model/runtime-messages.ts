import type { DirMode } from "../../entities/ocr";
import type { Rect } from "../../shared/model";

export type RuntimeMessage =
  | { readonly type: "ocr:toggle" }
  | { readonly type: "ocr:close" }
  | { readonly type: "clipboard:toggle" }
  | { readonly type: "ocr:warm"; readonly target?: "offscreen" }
  | { readonly type: "ocr:captured"; readonly jobId: string }
  | {
      readonly type: "ocr:progress";
      readonly target?: "background";
      readonly jobId: string;
      readonly tabId?: number;
      readonly status: string;
      readonly progress: number;
      readonly thumb?: string;
    }
  | {
      readonly type: "ocr:cancel";
      readonly target?: "offscreen";
      readonly jobId?: string;
    }
  | {
      readonly type: "ocr:capture";
      readonly jobId: string;
      readonly rect: Rect;
      readonly dpr: number;
      readonly dir: DirMode;
    }
  | {
      readonly type: "ocr:run";
      readonly target: "offscreen";
      readonly jobId: string;
      readonly dataUrl: string;
      readonly rect: Rect;
      readonly dpr: number;
      readonly dir: DirMode;
      readonly tabId: number;
    }
  | {
      readonly type: "clipboard:write";
      readonly target?: "offscreen";
      readonly text: string;
    };
