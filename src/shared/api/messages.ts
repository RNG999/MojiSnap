export type DirMode = "auto" | "h" | "v";

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface OcrResultResponse {
  readonly ok: boolean;
  readonly text?: string;
  readonly copied?: boolean;
  readonly thumb?: string;
  readonly cancelled?: boolean;
  readonly error?: string;
}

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
