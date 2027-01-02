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

/** Why a recognition gave no text: the job was cancelled, it ran out of time, or a step of it failed. */
export type OcrFailure =
  | { readonly kind: "cancelled" }
  | { readonly kind: "timedOut" }
  | { readonly kind: "failed"; readonly message: string };
