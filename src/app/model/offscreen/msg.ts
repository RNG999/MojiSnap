import type {
  BackgroundToOffscreenMsg,
  BackgroundToOffscreenResponses,
  Received,
} from "../../../entities/messaging";
import type { JobId } from "../../../shared/model";

export type OffscreenMsg =
  | {
      readonly kind: "Background";
      readonly msg: Received<BackgroundToOffscreenMsg, BackgroundToOffscreenResponses>;
    }
  | {
      readonly kind: "ProgressEmitted";
      readonly status: string;
      readonly progress: number;
      readonly now: number;
    }
  | { readonly kind: "JobFinished"; readonly jobId: JobId };
