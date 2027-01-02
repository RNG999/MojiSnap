import type { WritingMode } from "../../../entities/ocr";

export type OverlayMsg =
  | { readonly kind: "ChangeWritingMode"; readonly writingMode: WritingMode }
  | { readonly kind: "TogglePanel" }
  | { readonly kind: "PointerDown"; readonly x: number; readonly y: number }
  | { readonly kind: "PointerMove"; readonly x: number; readonly y: number }
  | { readonly kind: "PointerUp"; readonly x: number; readonly y: number }
  | { readonly kind: "PointerCancel" }
  | { readonly kind: "HideGuide" }
  | { readonly kind: "OpenClipboard" }
  | { readonly kind: "Close" };
