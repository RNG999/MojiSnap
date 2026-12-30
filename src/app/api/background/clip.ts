import { parseClipItems, toStoredClipItems, type ClipItem } from "../../../entities/clip";
import { createId } from "../../../shared/api";
import { CLIP_MAX_ITEMS, CLIP_STORAGE_KEY } from "../../../shared/config";
import {
  asClipId,
  maybe,
  nothing,
  toSafeImageDataUrl,
  type ClipId,
  type Maybe,
} from "../../../shared/model";

let clipWriteQueue: Promise<void> = Promise.resolve();

function enqueueClipWrite(
  transform: (current: readonly ClipItem[]) => readonly ClipItem[],
): Promise<void> {
  clipWriteQueue = clipWriteQueue
    .then(async () => {
      const res = await chrome.storage.local.get(CLIP_STORAGE_KEY);
      const list = parseClipItems(res[CLIP_STORAGE_KEY]);
      const next = transform(list);
      await chrome.storage.local.set({ [CLIP_STORAGE_KEY]: toStoredClipItems(next) });
    })
    .catch(() => {});
  return clipWriteQueue;
}

export function appendClip(text: string, thumb: Maybe<string>): Promise<void> {
  const entry: ClipItem = {
    id: asClipId(createId()),
    text,
    thumb: maybe(nothing(), toSafeImageDataUrl, thumb),
    createdAt: Date.now(),
  };
  return enqueueClipWrite((list) => [...list, entry].slice(-CLIP_MAX_ITEMS));
}

export function deleteClip(id: ClipId): Promise<void> {
  return enqueueClipWrite((list) => list.filter((item) => item.id !== id));
}

export function clearClips(): Promise<void> {
  return enqueueClipWrite(() => []);
}
