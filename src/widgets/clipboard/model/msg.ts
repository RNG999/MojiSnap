import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { ClipId, JobId } from "../../../shared/model";

export type ClipboardMsg =
  | { readonly kind: "ChangeCopySep"; readonly copySepId: CopySepId }
  | { readonly kind: "CancelJob"; readonly jobId: JobId }
  | { readonly kind: "DeleteItem"; readonly id: ClipId }
  | { readonly kind: "ClearAll" }
  | { readonly kind: "StartOcr" }
  | { readonly kind: "Close" }
  | { readonly kind: "ChangeSearch"; readonly query: string }
  | { readonly kind: "ClearSearch" }
  | { readonly kind: "ToggleSelect"; readonly id: ClipId }
  | { readonly kind: "ClearSelection" }
  | { readonly kind: "FocusItem"; readonly id: ClipId }
  | { readonly kind: "TogglePreview"; readonly id: ClipId }
  | { readonly kind: "ClosePreview" }
  | { readonly kind: "CopyOne"; readonly item: ClipItem }
  | { readonly kind: "BatchCopy" }
  | { readonly kind: "Zoom"; readonly src: string }
  | { readonly kind: "CloseZoom" };
