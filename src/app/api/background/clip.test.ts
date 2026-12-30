import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClipItem } from "../../../entities/clip";
import { CLIP_MAX_ITEMS, CLIP_STORAGE_KEY } from "../../../shared/config";
import { nothing, toSafeImageDataUrl } from "../../../shared/model";
import { appendClip, clearClips, deleteClip } from "./clip";

interface FakeStorage {
  readonly data: Record<string, unknown>;
}

function installFakeChromeStorage(initial: readonly ClipItem[] = []): FakeStorage {
  const data: Record<string, unknown> = { [CLIP_STORAGE_KEY]: [...initial] };
  const fakeChrome = {
    storage: {
      local: {
        get: vi.fn(async (key: string) => ({ [key]: data[key] })),
        set: vi.fn(async (items: Record<string, unknown>) => {
          Object.assign(data, items);
        }),
      },
      session: {
        setAccessLevel: vi.fn(async () => {}),
        set: vi.fn(async () => {}),
      },
    },
  };
  vi.stubGlobal("chrome", fakeChrome);
  return { data };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("appendClip", () => {
  it("caps history at CLIP_MAX_ITEMS and evicts oldest items first", async () => {
    const store = installFakeChromeStorage();

    for (let i = 1; i <= CLIP_MAX_ITEMS + 3; i += 1) {
      await appendClip(`item-${i}`, nothing());
    }

    const saved = store.data[CLIP_STORAGE_KEY] as ClipItem[];
    expect(saved).toHaveLength(CLIP_MAX_ITEMS);
    expect(saved[0]?.text).toBe("item-4");
    expect(saved[saved.length - 1]?.text).toBe(`item-${CLIP_MAX_ITEMS + 3}`);
  });

  it("serializes concurrent writes without losing entries and sanitizes thumb URLs", async () => {
    const store = installFakeChromeStorage();
    const validThumb = "data:image/png;base64,iVBORw0KGgo=";

    await Promise.all([
      appendClip("first", toSafeImageDataUrl(validThumb)),
      appendClip("second", toSafeImageDataUrl("javascript:alert(1)")),
      appendClip("third", nothing()),
    ]);

    const saved = store.data[CLIP_STORAGE_KEY] as { text: string; thumb: string }[];
    expect(saved.map((item) => item.text)).toEqual(["first", "second", "third"]);
    expect(saved[0]?.thumb).toBe(validThumb);
    expect(saved[1]?.thumb).toBe("");
    expect(saved[2]?.thumb).toBe("");
  });

  it("serializes deleteClip and clearClips on the same write queue as appendClip", async () => {
    const store = installFakeChromeStorage();

    await appendClip("keep", nothing());
    await appendClip("drop", nothing());
    const before = store.data[CLIP_STORAGE_KEY] as ClipItem[];
    const dropId = before[1]?.id;
    expect(dropId).toBeDefined();

    if (dropId) {
      await Promise.all([deleteClip(dropId), appendClip("after-delete", nothing())]);
    }
    const afterDelete = store.data[CLIP_STORAGE_KEY] as ClipItem[];
    expect(afterDelete.map((item) => item.text)).toEqual(["keep", "after-delete"]);

    await clearClips();
    expect(store.data[CLIP_STORAGE_KEY]).toEqual([]);
  });
});
