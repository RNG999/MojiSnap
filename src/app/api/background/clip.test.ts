import { describe, expect, it } from "vitest";
import type { ClipItem } from "../../../entities/clip";
import { CLIP_MAX_ITEMS, CLIP_STORAGE_KEY } from "../../../shared/config";
import { nothing, toSafeImageDataUrl } from "../../../shared/model";
import { appendClip, clearClips, deleteClip, type ClipNeeds } from "./clip";

function storeWith(initial: readonly ClipItem[] = []) {
  const data: Record<string, unknown> = { [CLIP_STORAGE_KEY]: [...initial] };
  const ids = { next: 0 };
  const env: ClipNeeds = {
    chrome: {
      storage: {
        local: {
          get: async (key) => ({ [key]: data[key] }),
          set: async (items) => {
            Object.assign(data, items);
          },
        },
      },
    },
    crypto: {
      randomUUID: () => {
        ids.next += 1;
        return `clip-${ids.next}`;
      },
    },
    Date: { now: () => 1700 },
    Math: { random: () => 0 },
    state: { clipWrites: Promise.resolve() },
  };
  return { data, env };
}

describe("appendClip", () => {
  it("caps history at CLIP_MAX_ITEMS and evicts oldest items first", async () => {
    const store = storeWith();

    for (let i = 1; i <= CLIP_MAX_ITEMS + 3; i += 1) {
      await appendClip(store.env, `item-${i}`, nothing());
    }

    const saved = store.data[CLIP_STORAGE_KEY] as ClipItem[];
    expect(saved).toHaveLength(CLIP_MAX_ITEMS);
    expect(saved[0]?.text).toBe("item-4");
    expect(saved[saved.length - 1]?.text).toBe(`item-${CLIP_MAX_ITEMS + 3}`);
  });

  it("serializes concurrent writes without losing entries and sanitizes thumb URLs", async () => {
    const store = storeWith();
    const validThumb = "data:image/png;base64,iVBORw0KGgo=";

    await Promise.all([
      appendClip(store.env, "first", toSafeImageDataUrl(validThumb)),
      appendClip(store.env, "second", toSafeImageDataUrl("javascript:alert(1)")),
      appendClip(store.env, "third", nothing()),
    ]);

    const saved = store.data[CLIP_STORAGE_KEY] as { text: string; thumb: string }[];
    expect(saved.map((item) => item.text)).toEqual(["first", "second", "third"]);
    expect(saved[0]?.thumb).toBe(validThumb);
    expect(saved[1]?.thumb).toBe("");
    expect(saved[2]?.thumb).toBe("");
  });

  it("serializes deleteClip and clearClips on the same write queue as appendClip", async () => {
    const store = storeWith();

    await appendClip(store.env, "keep", nothing());
    await appendClip(store.env, "drop", nothing());
    const before = store.data[CLIP_STORAGE_KEY] as ClipItem[];
    const dropId = before[1]?.id;
    expect(dropId).toBeDefined();

    if (dropId) {
      await Promise.all([
        deleteClip(store.env, dropId),
        appendClip(store.env, "after-delete", nothing()),
      ]);
    }
    const afterDelete = store.data[CLIP_STORAGE_KEY] as ClipItem[];
    expect(afterDelete.map((item) => item.text)).toEqual(["keep", "after-delete"]);

    await clearClips(store.env);
    expect(store.data[CLIP_STORAGE_KEY]).toEqual([]);
  });
});
