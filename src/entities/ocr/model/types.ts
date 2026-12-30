import type { Maybe } from "../../../shared/model";

export type OcrResultResponse =
  | {
      readonly kind: "ok";
      readonly text: string;
      readonly copied: boolean;
      readonly thumb: Maybe<string>;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly error: string };
