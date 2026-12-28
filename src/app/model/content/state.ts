import type { HistoryItem, JoinSepId } from "../../../entities/clip";
import type { DirMode, RunningJob } from "../../../entities/ocr";
import { nothing, type ClipId, type Maybe, type Rect } from "../../../shared/model";
import type { ToastItem } from "../../../widgets/toast";

type PanelMode = "closed" | "overlay" | "clipboard";

export interface ActiveJobState {
  readonly cancelled: boolean;
}

export interface OverlayUiState {
  readonly panelOpen: boolean;
  readonly dragging: boolean;
  readonly startX: number;
  readonly startY: number;
  readonly guide: { readonly x: number; readonly y: number; readonly visible: boolean };
  readonly rect: Maybe<Rect>;
}

export interface ClipboardUiState {
  readonly selectedIds: readonly ClipId[];
  readonly previewId: Maybe<ClipId>;
  readonly removingIds: readonly ClipId[];
  readonly copiedId: Maybe<ClipId>;
  readonly joinCopiedChars: Maybe<number>;
  readonly zoomedImg: Maybe<string>;
}

export interface ContentModel {
  readonly dir: DirMode;
  readonly joinSepId: JoinSepId;
  readonly panel: PanelMode;
  readonly historyItems: readonly HistoryItem[];
  readonly runningJobs: readonly RunningJob[];
  readonly activeJobs: Readonly<Record<string, ActiveJobState>>;
  readonly toasts: readonly ToastItem[];
  readonly toastHiddenForCapture: boolean;
  readonly overlay: OverlayUiState;
  readonly clipboard: ClipboardUiState;
}

export const INITIAL_OVERLAY_UI: OverlayUiState = {
  panelOpen: false,
  dragging: false,
  startX: 0,
  startY: 0,
  guide: { x: 0, y: 0, visible: false },
  rect: nothing(),
};

export const INITIAL_CLIPBOARD_UI: ClipboardUiState = {
  selectedIds: [],
  previewId: nothing(),
  removingIds: [],
  copiedId: nothing(),
  joinCopiedChars: nothing(),
  zoomedImg: nothing(),
};

export const INITIAL_CONTENT_MODEL: ContentModel = {
  dir: "auto",
  joinSepId: "blank",
  panel: "closed",
  historyItems: [],
  runningJobs: [],
  activeJobs: {},
  toasts: [],
  toastHiddenForCapture: false,
  overlay: INITIAL_OVERLAY_UI,
  clipboard: INITIAL_CLIPBOARD_UI,
};
