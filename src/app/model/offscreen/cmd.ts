import type { CallNo } from "../../../entities/messaging";
import type { Maybe, OpOf, PerformedAs } from "../../../shared/model";
import type { OffscreenMsg } from "./msg";
import type { OcrRunRequest, OffscreenSignature } from "./signature";

interface OwnCmdSignature {
  readonly RunOcrJob: {
    readonly in: { readonly request: OcrRunRequest };
    readonly out: Maybe<OffscreenMsg>;
  };
  readonly WriteClipboard: {
    readonly in: { readonly callNo: CallNo<{ readonly ok: boolean }>; readonly text: string };
    readonly out: Maybe<OffscreenMsg>;
  };
}

/** What `update` asks for: each command gives the message its program ends with, if any. */
export type OffscreenCmdSignature = OwnCmdSignature &
  PerformedAs<
    OffscreenSignature,
    "CancelJob" | "Reply" | "SendProgressToBackground" | "WarmOcrEngine",
    Maybe<OffscreenMsg>
  >;

export type OffscreenCmd = OpOf<OffscreenCmdSignature>;
