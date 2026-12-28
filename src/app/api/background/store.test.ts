import { afterEach, describe, expect, it, vi } from "vitest";
import type { HistoryItem } from "../../../entities/clip";
import { HISTORY_MAX_ITEMS, HISTORY_STORAGE_KEY } from "../../../shared/config";
import { appendHistory } from "./store";

interface FakeStorage {
  readonly data: Record<string, unknown>;
}

function installFakeChromeStorage(initial: readonly HistoryItem[] = []): FakeStorage {
  const data: Record<string, unknown> = { [HISTORY_STORAGE_KEY]: [...initial] };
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

describe("appendHistory", () => {
  it("caps history at HISTORY_MAX_ITEMS and evicts oldest items first", async () => {
    const store = installFakeChromeStorage();

    for (let i = 1; i <= HISTORY_MAX_ITEMS + 3; i += 1) {
      await appendHistory(`item-${i}`);
    }

    const saved = store.data[HISTORY_STORAGE_KEY] as HistoryItem[];
    expect(saved).toHaveLength(HISTORY_MAX_ITEMS);
    expect(saved[0]?.text).toBe("item-4");
    expect(saved[saved.length - 1]?.text).toBe(`item-${HISTORY_MAX_ITEMS + 3}`);
  });

  it("serializes concurrent writes without losing entries and sanitizes thumb URLs", async () => {
    const store = installFakeChromeStorage();
    const validThumb = "data:image/png;base64,iVBORw0KGgo=";

    await Promise.all([
      appendHistory("first", validThumb),
      appendHistory("second", "javascript:alert(1)"),
      appendHistory("third"),
    ]);

    const saved = store.data[HISTORY_STORAGE_KEY] as HistoryItem[];
    expect(saved.map((item) => item.text)).toEqual(["first", "second", "third"]);
    expect(saved[0]?.thumb).toBe(validThumb);
    expect(saved[1]?.thumb).toBe("");
    expect(saved[2]?.thumb).toBe("");
  });
});
