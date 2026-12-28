import type { HistoryItem, JoinSepId } from "../../../entities/clip";
import type { DirMode, RunningJob } from "../../../entities/ocr";
import type { ToastItem } from "../../../widgets/toast";

type PanelMode = "closed" | "overlay" | "clipboard";

export interface ActiveJobState {
  readonly cancelled: boolean;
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
}

export const INITIAL_CONTENT_MODEL: ContentModel = {
  dir: "auto",
  joinSepId: "blank",
  panel: "closed",
  historyItems: [],
  runningJobs: [],
  activeJobs: {},
  toasts: [],
  toastHiddenForCapture: false,
};
