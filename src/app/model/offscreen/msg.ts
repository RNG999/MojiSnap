import type { BackgroundToOffscreenMsg } from "../../../entities/messaging";
import type { JobId } from "../../../shared/model";

export type OffscreenMsg =
  | {
      readonly kind: "Background";
      readonly msg: BackgroundToOffscreenMsg;
      readonly requestId: string;
    }
  | {
      readonly kind: "ProgressEmitted";
      readonly status: string;
      readonly progress: number;
      readonly now: number;
    }
  | { readonly kind: "JobFinished"; readonly jobId: JobId };
