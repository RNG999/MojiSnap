import { toStoredRunningJobs, type RunningJob } from "../../../entities/ocr";
import { RUNNING_JOBS_STORAGE_KEY } from "../../../shared/config";

function sessionArea(): chrome.storage.SessionStorageArea {
  return chrome.storage.session;
}

export function initBackgroundSessionAccess(): void {
  void sessionArea()
    .setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" })
    .catch(() => {});
}

export function saveRunningJobs(jobs: readonly RunningJob[]): void {
  void sessionArea()
    .set({ [RUNNING_JOBS_STORAGE_KEY]: toStoredRunningJobs(jobs) })
    .catch(() => {});
}
