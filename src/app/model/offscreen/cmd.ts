import type { CallNo } from "../../../entities/messaging";
import type { OcrRunRequest, OffscreenOp } from "./signature";

/** An operation is a command as it is; the others are sequences of operations (program.ts). */
export type OffscreenCmd =
  | OffscreenOp
  | { readonly kind: "RunOcrJob"; readonly request: OcrRunRequest }
  | {
      readonly kind: "WriteClipboard";
      readonly callNo: CallNo<{ readonly ok: boolean }>;
      readonly text: string;
    };
