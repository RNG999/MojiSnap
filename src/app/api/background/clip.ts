import { parseClipItems, type ClipItem } from "../../../entities/clip";
import { CLIP_MAX_ITEMS, CLIP_STORAGE_KEY } from "../../../shared/config";
import { createId } from "../../../shared/lib/id";
import { asClipId, toSafeImageDataUrl } from "../../../shared/model";

let clipWriteQueue: Promise<void> = Promise.resolve();

export function appendClip(text: string, thumb = ""): Promise<void> {
  const entry: ClipItem = {
    id: asClipId(createId()),
    text,
    thumb: toSafeImageDataUrl(thumb),
    createdAt: Date.now(),
  };
  clipWriteQueue = clipWriteQueue
    .then(async () => {
      const res = await chrome.storage.local.get(CLIP_STORAGE_KEY);
      const list = parseClipItems(res[CLIP_STORAGE_KEY]);
      const next = [...list, entry].slice(-CLIP_MAX_ITEMS);
      await chrome.storage.local.set({ [CLIP_STORAGE_KEY]: next });
    })
    .catch(() => {});
  return clipWriteQueue;
}
