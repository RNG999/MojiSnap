import type { ClipItem, CopySepId } from "../../../entities/clip";
import type { ClipId, JobId } from "../../../shared/model";

export type ClipboardMsg =
  | { readonly kind: "ChangeCopySep"; readonly copySepId: CopySepId }
  | { readonly kind: "CancelJob"; readonly jobId: JobId }
  | { readonly kind: "DeleteClip"; readonly id: ClipId }
  | { readonly kind: "ClearClips" }
  | { readonly kind: "StartOcr" }
  | { readonly kind: "Close" }
  | { readonly kind: "ChangeSearch"; readonly query: string }
  | { readonly kind: "ClearSearch" }
  | { readonly kind: "ToggleSelect"; readonly id: ClipId }
  | { readonly kind: "ClearSelection" }
  | { readonly kind: "SetClipCursor"; readonly id: ClipId }
  | { readonly kind: "TogglePreview"; readonly id: ClipId }
  | { readonly kind: "ClosePreview" }
  | { readonly kind: "CopyClip"; readonly item: ClipItem }
  | { readonly kind: "CopySelectedClips" }
  | { readonly kind: "Zoom"; readonly src: string }
  | { readonly kind: "CloseZoom" };
