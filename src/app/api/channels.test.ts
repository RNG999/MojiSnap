import { afterEach, describe, expect, it, vi } from "vitest";
import { sendOffscreenToBg, sendToBackground, sendToOffscreen } from "./channels";

describe("typed session channels", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("forwards ContentToBg, BgToOffscreen, and OffscreenToBg messages through chrome.runtime.sendMessage", async () => {
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("chrome", { runtime: { sendMessage } });

    await expect(sendToBackground({ type: "ocr:warm" })).resolves.toEqual({ ok: true });
    await expect(sendToOffscreen({ target: "offscreen", type: "ocr:warm" })).resolves.toEqual({
      ok: true,
    });
    await expect(
      sendOffscreenToBg({
        target: "background",
        type: "ocr:progress",
        jobId: "j1",
        tabId: 1,
        status: "running",
        progress: 0.5,
      }),
    ).resolves.toEqual({ ok: true });

    expect(sendMessage).toHaveBeenCalledTimes(3);
  });
});
