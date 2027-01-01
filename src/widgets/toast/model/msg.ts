export type ToastMsg =
  | { readonly kind: "CancelJob"; readonly id: string }
  | { readonly kind: "ClickOk"; readonly id: string };
