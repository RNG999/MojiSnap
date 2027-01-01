import type { BackgroundToOffscreenSignature, Received } from "../../../entities/messaging";
import type { JobId } from "../../../shared/model";

export type OffscreenMsg =
  | {
      readonly kind: "Background";
      readonly msg: Received<BackgroundToOffscreenSignature>;
    }
  | {
      readonly kind: "ProgressEmitted";
      readonly status: string;
      readonly progress: number;
      readonly now: number;
    }
  | { readonly kind: "JobFinished"; readonly jobId: JobId };
