import type { HistoryItem } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import {
  HISTORY_MAX_ITEMS,
  HISTORY_STORAGE_KEY,
  RUNNING_JOBS_STORAGE_KEY,
} from "../../../shared/config";
import { createId } from "../../../shared/lib/id";
import { asClipId, toSafeImageDataUrl } from "../../../shared/model";

let historyWriteQueue: Promise<void> = Promise.resolve();

export function initBackgroundSessionAccess(): void {
  void chrome.storage.session
    .setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" })
    .catch(() => {});
}

export function saveRunningJobs(jobs: readonly RunningJob[]): void {
  void chrome.storage.session.set({ [RUNNING_JOBS_STORAGE_KEY]: jobs }).catch(() => {});
}

export function appendHistory(text: string, thumb = ""): Promise<void> {
  const entry: HistoryItem = {
    id: asClipId(createId()),
    text,
    thumb: toSafeImageDataUrl(thumb),
    createdAt: Date.now(),
  };
  historyWriteQueue = historyWriteQueue
    .then(async () => {
      const res = await chrome.storage.local.get(HISTORY_STORAGE_KEY);
      const list = Array.isArray(res[HISTORY_STORAGE_KEY])
        ? (res[HISTORY_STORAGE_KEY] as HistoryItem[])
        : [];
      const next = [...list, entry].slice(-HISTORY_MAX_ITEMS);
      await chrome.storage.local.set({ [HISTORY_STORAGE_KEY]: next });
    })
    .catch(() => {});
  return historyWriteQueue;
}
