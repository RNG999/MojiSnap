import type { JobId, Maybe } from "../../../shared/model";
import type { OcrRunRequest } from "./signature";

export type OffscreenActiveJob =
  | { readonly kind: "idle" }
  | {
      readonly kind: "running";
      readonly jobId: JobId;
      readonly tabId: number;
      readonly lastProgressSentAt: number;
      readonly lastProgressStatus: Maybe<string>;
    };

export interface OffscreenModel {
  readonly active: OffscreenActiveJob;
  readonly queue: readonly OcrRunRequest[];
  readonly cancelledJobIds: readonly JobId[];
}

export const INITIAL_OFFSCREEN_MODEL: OffscreenModel = {
  active: { kind: "idle" },
  queue: [],
  cancelledJobIds: [],
};
