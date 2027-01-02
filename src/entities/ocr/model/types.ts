import { isBoolean, isString } from "../../../shared/lib/guard";
import {
  isKindOf,
  isMaybeOf,
  isSafeImageDataUrl,
  type Maybe,
  type SafeImageDataUrl,
} from "../../../shared/model";

export type OcrResultResponse =
  | {
      readonly kind: "ok";
      readonly text: string;
      readonly copied: boolean;
      readonly thumb: Maybe<SafeImageDataUrl>;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly error: string };

export const isOcrResultResponse = isKindOf<OcrResultResponse>({
  ok: { text: isString, copied: isBoolean, thumb: isMaybeOf(isSafeImageDataUrl) },
  cancelled: {},
  error: { error: isString },
});

/** Why no source gave an asset: the last one tried was too slow, gave other bytes, or gave none. */
export type AssetFailureReason = "fetchTimedOut" | "hashMismatch" | "fetchFailed";

/** No source gave a model or a vocabulary the recognition needs. */
export interface AssetFailure {
  readonly kind: "assetUnavailable";
  readonly file: string;
  readonly reason: AssetFailureReason;
}

/** Why one step of a recognition gave nothing; ending a job early is no failure of a step. */
export type OcrStepFailure = AssetFailure | { readonly kind: "failed"; readonly message: string };

/**
 * Why a recognition gave no text: the job was cancelled, it ran out of time, or a step of it
 * failed.
 */
export type OcrFailure =
  | { readonly kind: "cancelled" }
  | { readonly kind: "timedOut" }
  | OcrStepFailure;
