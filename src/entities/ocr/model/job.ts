import {
  asJobId,
  clampRatio,
  toSafeImageDataUrl,
  type JobId,
  type Ratio,
} from "../../../shared/model";

export interface RunningJob {
  readonly id: JobId;
  readonly status: string;
  readonly progress: Ratio;
  readonly thumb: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && Boolean(value);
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
            thumb: typeof entry["thumb"] === "string" ? toSafeImageDataUrl(entry["thumb"]) : "",
          },
        ]
      : [],
  );
}
