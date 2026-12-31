import { describe, expect, it, vi, type Mock } from "vitest";
import { nothing } from "../../../shared/model";
import { ensureOffscreenDocument, type OffscreenNeeds } from "./offscreen";

function envWith(getContexts: Mock, createDocument: Mock): OffscreenNeeds {
  return {
    chrome: {
      runtime: { getURL: (p) => `chrome-extension://ext/${p}`, getContexts },
      offscreen: { createDocument },
    },
    state: { creatingOffscreen: nothing() },
  };
}

describe("ensureOffscreenDocument", () => {
  it("skips creation when offscreen context already exists and deduplicates concurrent creation", async () => {
    const getContexts = vi.fn().mockResolvedValueOnce([{ contextType: "OFFSCREEN_DOCUMENT" }]);
    const createDocument = vi.fn().mockResolvedValue(undefined);
    const env = envWith(getContexts, createDocument);

    await ensureOffscreenDocument(env);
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

    const p1 = ensureOffscreenDocument(env);
    const p2 = ensureOffscreenDocument(env);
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
    const env = envWith(vi.fn().mockResolvedValue([]), createDocument);

    await expect(ensureOffscreenDocument(env)).resolves.toBeUndefined();
    await expect(ensureOffscreenDocument(env)).rejects.toThrow("unexpected offscreen failure");
  });
});
