import type { ClipItem, ClipTextDraft, CopySepId } from "../../../entities/clip";
import type { WritingMode, RunningJob } from "../../../entities/ocr";
import {
  maybe,
  nothing,
  type ClipId,
  type Maybe,
  type Rect,
  type ToastItem,
} from "../../../shared/model";

export interface ActiveJobState {
  readonly cancelled: boolean;
}

export type OverlayDragState =
  | { readonly kind: "idle" }
  | {
      readonly kind: "dragging";
      readonly startX: number;
      readonly startY: number;
      readonly rect: Rect;
    };

export interface ClosedPanelState {
  readonly kind: "closed";
}

export interface OverlayPanelState {
  readonly kind: "overlay";
  readonly panelOpen: boolean;
  readonly drag: OverlayDragState;
  readonly guide: { readonly x: number; readonly y: number; readonly visible: boolean };
}

/** The clip shown beside the list, and the text being typed in its place, if any. */
export interface ClipPreview {
  readonly id: ClipId;
  readonly draft: Maybe<ClipTextDraft>;
}

export function hasEditDraft(panel: ClipPanelState): boolean {
  return maybe(panel.preview, false, (preview) => maybe(preview.draft, false, () => true));
}

export interface ClipPanelState {
  readonly kind: "clips";
  readonly searchQuery: string;
  readonly cursorId: Maybe<ClipId>;
  readonly selectedIds: readonly ClipId[];
  readonly preview: Maybe<ClipPreview>;
  /** The text being typed in place of the previewed clip's, while it is being edited. */
  readonly removingIds: readonly ClipId[];
  readonly copiedId: Maybe<ClipId>;
  readonly batchCopiedChars: Maybe<number>;
  readonly zoomedThumbnail: Maybe<string>;
}

export type PanelState = ClosedPanelState | OverlayPanelState | ClipPanelState;

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export interface ContentModel {
  readonly viewport: Viewport;
  readonly now: number;
  readonly writingMode: WritingMode;
  readonly copySepId: CopySepId;
  readonly panel: PanelState;
  readonly clips: readonly ClipItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly activeJobs: Readonly<Record<string, ActiveJobState>>;
  readonly toasts: readonly ToastItem[];
  readonly toastHiddenForCapture: boolean;
}

export const CLOSED_PANEL: ClosedPanelState = { kind: "closed" };

export const INITIAL_OVERLAY_PANEL: OverlayPanelState = {
  kind: "overlay",
  panelOpen: false,
  drag: { kind: "idle" },
  guide: { x: 0, y: 0, visible: false },
};

export const INITIAL_CLIP_PANEL: ClipPanelState = {
  kind: "clips",
  searchQuery: "",
  cursorId: nothing(),
  selectedIds: [],
  preview: nothing(),
  removingIds: [],
  copiedId: nothing(),
  batchCopiedChars: nothing(),
  zoomedThumbnail: nothing(),
};

export const INITIAL_CONTENT_MODEL: ContentModel = {
  viewport: { width: 0, height: 0 },
  now: 0,
  writingMode: "auto",
  copySepId: "blank",
  panel: CLOSED_PANEL,
  clips: [],
  runningJobs: [],
  activeJobs: {},
  toasts: [],
  toastHiddenForCapture: false,
};
