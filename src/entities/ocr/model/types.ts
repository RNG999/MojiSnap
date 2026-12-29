export type OcrResultResponse =
  | {
      readonly kind: "ok";
      readonly text: string;
      readonly copied: boolean;
      readonly thumb: string;
    }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly error: string };
