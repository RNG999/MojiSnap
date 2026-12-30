import { isBoolean, isString } from "../../../shared/lib/guard";
import { isKinded, isMaybeOf, type Maybe } from "../../../shared/model";

export type OcrResultResponse =
  | {
      readonly kind: "ok";
      readonly text: string;
      readonly copied: boolean;
      readonly thumb: Maybe<string>;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly error: string };

export const isOcrResultResponse = isKinded<OcrResultResponse>({
  ok: { text: isString, copied: isBoolean, thumb: isMaybeOf(isString) },
  cancelled: {},
  error: { error: isString },
});
