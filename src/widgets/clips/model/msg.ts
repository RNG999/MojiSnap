import type { ClipItem, CopySepId, DraftSide } from "../../../entities/clip";
import type { ClipId, JobId } from "../../../shared/model";

export type ClipPanelMsg =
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
  | { readonly kind: "StartEdit" }
  | { readonly kind: "ChangeEditDraft"; readonly text: string }
  | { readonly kind: "ShowDraftSide"; readonly side: DraftSide }
  | { readonly kind: "SaveEdit" }
  | { readonly kind: "CancelEdit" }
  | { readonly kind: "RevertToExtracted"; readonly id: ClipId }
  | { readonly kind: "CopyClip"; readonly item: ClipItem }
  | { readonly kind: "CopySelectedClips" }
  | { readonly kind: "Zoom"; readonly src: string }
  | { readonly kind: "CloseZoom" };
