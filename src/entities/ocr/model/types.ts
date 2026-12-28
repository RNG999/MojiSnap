import type { DirMode } from "../../../shared/api";

export const DIR_MODES: ReadonlyArray<{
  readonly id: DirMode;
  readonly label: string;
}> = [
  { id: "auto", label: "自動" },
  { id: "h", label: "横書き" },
  { id: "v", label: "縦書き" },
];

export type ToastTone = "info" | "ok" | "cancel" | "error";

export interface ToastItem {
  readonly id: string;
  readonly message: string;
  readonly tone: ToastTone;
  readonly progress: number | null;
  readonly meta: string;
  readonly cancellable: boolean;
  readonly leaving: boolean;
}

export interface RunningJob {
  readonly id: string;
  readonly status: string;
  readonly progress: number;
  readonly thumb: string;
}
