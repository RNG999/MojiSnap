import { toStoredRunningJobs, type RunningJob } from "../../../entities/ocr";
import { RUNNING_JOBS_STORAGE_KEY } from "../../../shared/config";

export interface SessionNeeds {
  readonly chrome: {
    readonly storage: {
      readonly session: { readonly set: (items: Record<string, unknown>) => Promise<void> };
    };
  };
}

export function saveRunningJobs({ chrome }: SessionNeeds, jobs: readonly RunningJob[]): void {
  void chrome.storage.session
    .set({ [RUNNING_JOBS_STORAGE_KEY]: toStoredRunningJobs(jobs) })
    .catch(() => {});
}
