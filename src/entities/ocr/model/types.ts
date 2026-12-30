import { isBoolean, isString } from "../../../shared/lib/guard";
import {
  isKinded,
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

export const isOcrResultResponse = isKinded<OcrResultResponse>({
  ok: { text: isString, copied: isBoolean, thumb: isMaybeOf(isSafeImageDataUrl) },
  cancelled: {},
  error: { error: isString },
});
