import type { OcrRunRequest, OffscreenOp } from "./ops";

/** An operation is a command as it is; the others are sequences of operations (program.ts). */
export type OffscreenCmd =
  | OffscreenOp
  | { readonly kind: "RunOcrJob"; readonly request: OcrRunRequest }
  | { readonly kind: "WriteClipboard"; readonly requestId: string; readonly text: string };
