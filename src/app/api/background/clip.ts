import { parseClipItems, toStoredClipItems, type ClipItem } from "../../../entities/clip";
import { createId, type IdSource } from "../../../shared/api";
import { CLIP_MAX_ITEMS, CLIP_STORAGE_KEY } from "../../../shared/config";
import { asClipId, type ClipId, type Maybe, type SafeImageDataUrl } from "../../../shared/model";

interface ClipStore {
  readonly chrome: {
    readonly storage: {
      readonly local: {
        readonly get: (key: string) => Promise<Record<string, unknown>>;
        readonly set: (items: Record<string, unknown>) => Promise<void>;
      };
    };
  };
  readonly state: { clipWrites: Promise<void> };
}

export type ClipNeeds = ClipStore & IdSource;

function enqueueClipWrite(
  { chrome, state }: ClipStore,
  transform: (current: readonly ClipItem[]) => readonly ClipItem[],
): Promise<void> {
  state.clipWrites = state.clipWrites
    .then(async () => {
      const stored = await chrome.storage.local.get(CLIP_STORAGE_KEY);
      const list = parseClipItems(stored[CLIP_STORAGE_KEY]);
      const next = transform(list);
      await chrome.storage.local.set({ [CLIP_STORAGE_KEY]: toStoredClipItems(next) });
    })
    .catch(() => {});
  return state.clipWrites;
}

export function appendClip(
  env: ClipNeeds,
  text: string,
  thumb: Maybe<SafeImageDataUrl>,
): Promise<void> {
  const entry: ClipItem = {
    id: asClipId(createId(env)),
    text,
    thumb,
    createdAt: env.Date.now(),
  };
  return enqueueClipWrite(env, (list) => [...list, entry].slice(-CLIP_MAX_ITEMS));
}

export function deleteClip(env: ClipStore, id: ClipId): Promise<void> {
  return enqueueClipWrite(env, (list) => list.filter((item) => item.id !== id));
}

export function clearClips(env: ClipStore): Promise<void> {
  return enqueueClipWrite(env, () => []);
}
