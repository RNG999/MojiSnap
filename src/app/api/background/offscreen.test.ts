import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureOffscreenDocument } from "./offscreen";

describe("ensureOffscreenDocument", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("skips creation when offscreen context already exists and deduplicates concurrent creation", async () => {
    const getContexts = vi.fn().mockResolvedValueOnce([{ contextType: "OFFSCREEN_DOCUMENT" }]);
    const createDocument = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("chrome", {
      runtime: {
        getURL: (p: string) => `chrome-extension://ext/${p}`,
        getContexts,
        ContextType: { OFFSCREEN_DOCUMENT: "OFFSCREEN_DOCUMENT" },
      },
      offscreen: {
        createDocument,
        Reason: { WORKERS: "WORKERS", CLIPBOARD: "CLIPBOARD" },
      },
    });

    await ensureOffscreenDocument();
    expect(createDocument).not.toHaveBeenCalled();

    // Concurrent calls share a single createDocument invocation
    getContexts.mockResolvedValue([]);
    let resolveCreate: (() => void) | undefined;
    createDocument.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          resolveCreate = resolve;
        }),
    );

    const p1 = ensureOffscreenDocument();
    const p2 = ensureOffscreenDocument();
    await vi.waitFor(() => expect(createDocument).toHaveBeenCalledTimes(1));
    resolveCreate?.();
    await Promise.all([p1, p2]);
    expect(createDocument).toHaveBeenCalledTimes(1);
  });

  it("ignores single-offscreen-document race error and rethrows unexpected errors", async () => {
    const createDocument = vi
      .fn()
      .mockRejectedValueOnce(new Error("Only a single offscreen document may be created."))
      .mockRejectedValueOnce(new Error("unexpected offscreen failure"));
    vi.stubGlobal("chrome", {
      runtime: {
        getURL: (p: string) => `chrome-extension://ext/${p}`,
        getContexts: vi.fn().mockResolvedValue([]),
        ContextType: { OFFSCREEN_DOCUMENT: "OFFSCREEN_DOCUMENT" },
      },
      offscreen: {
        createDocument,
        Reason: { WORKERS: "WORKERS", CLIPBOARD: "CLIPBOARD" },
      },
    });

    await expect(ensureOffscreenDocument()).resolves.toBeUndefined();
    await expect(ensureOffscreenDocument()).rejects.toThrow("unexpected offscreen failure");
  });
});
