export type ToastMsg =
  | { readonly kind: "Cancel"; readonly id: string }
  | { readonly kind: "ClickOk"; readonly id: string };
