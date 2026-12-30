import type { Maybe } from "./maybe";
import type { Ratio } from "./refinement";

interface ToastBase {
  readonly id: string;
  readonly message: string;
  readonly leaving: boolean;
}

export type ToastItem =
  | (ToastBase & {
      readonly kind: "progress";
      readonly progress: Ratio;
      readonly meta: Maybe<string>;
      readonly cancellable: boolean;
    })
  | (ToastBase & {
      readonly kind: "ok";
      readonly meta: Maybe<string>;
    })
  | (ToastBase & { readonly kind: "cancel" })
  | (ToastBase & { readonly kind: "error" });
