import { isRecord } from "../../../shared/lib/guard";
import {
  asJobId,
  clampRatio,
  fromMaybe,
  toSafeImageDataUrl,
  type JobId,
  type Maybe,
  type Ratio,
  type SafeImageDataUrl,
} from "../../../shared/model";

export interface RunningJob {
  readonly id: JobId;
  readonly status: string;
  readonly progress: Ratio;
  readonly thumb: Maybe<SafeImageDataUrl>;
}

/** A job as chrome.storage.session keeps it; a job without a thumbnail stores "". */
interface StoredRunningJob {
  readonly id: string;
  readonly status: string;
  readonly progress: number;
  readonly thumb: string;
}

export function toStoredRunningJobs(jobs: readonly RunningJob[]): readonly StoredRunningJob[] {
  return jobs.map((job) => ({ ...job, thumb: fromMaybe<string>("", job.thumb) }));
}

export function parseRunningJobs(raw: unknown): readonly RunningJob[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw.flatMap((entry): readonly RunningJob[] =>
    isRecord(entry) &&
    typeof entry["id"] === "string" &&
    typeof entry["status"] === "string" &&
    typeof entry["progress"] === "number"
      ? [
          {
            id: asJobId(entry["id"]),
            status: entry["status"],
            progress: clampRatio(entry["progress"]),
            thumb: toSafeImageDataUrl(entry["thumb"]),
          },
        ]
      : [],
  );
}
