import { parseClipItems, type ClipItem } from "../../../entities/clip";
import type { RunningJob } from "../../../entities/ocr";
import { CLIP_MAX_ITEMS, CLIP_STORAGE_KEY, RUNNING_JOBS_STORAGE_KEY } from "../../../shared/config";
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

export function appendClip(text: string, thumb = ""): Promise<void> {
  const entry: ClipItem = {
    id: asClipId(createId()),
    text,
    thumb: toSafeImageDataUrl(thumb),
    createdAt: Date.now(),
  };
  historyWriteQueue = historyWriteQueue
    .then(async () => {
      const res = await chrome.storage.local.get(CLIP_STORAGE_KEY);
      const list = parseClipItems(res[CLIP_STORAGE_KEY]);
      const next = [...list, entry].slice(-CLIP_MAX_ITEMS);
      await chrome.storage.local.set({ [CLIP_STORAGE_KEY]: next });
    })
    .catch(() => {});
  return historyWriteQueue;
}
