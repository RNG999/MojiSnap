import type { Ratio } from "../../../shared/model";

interface ToastBase {
  readonly id: string;
  readonly message: string;
  readonly leaving: boolean;
}

export type ToastItem =
  | (ToastBase & {
      readonly kind: "progress";
      readonly progress: Ratio;
      readonly meta: string;
      readonly cancellable: boolean;
    })
  | (ToastBase & {
      readonly kind: "ok";
      readonly meta: string;
    })
  | (ToastBase & { readonly kind: "cancel" })
  | (ToastBase & { readonly kind: "error" });
