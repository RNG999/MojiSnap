import { describe, expect, it, vi } from "vitest";
import { asJobId, just, nothing, ok } from "../../shared/model";
import {
  backgroundToOffscreen,
  contentToBackground,
  offscreenToBackground,
} from "../../entities/messaging";
import { askChannel } from "./channels";

describe("typed session channels", () => {
  it("forwards ContentToBackground, BackgroundToOffscreen, and OffscreenToBackground messages through chrome.runtime.sendMessage", async () => {
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    const chrome = { runtime: { id: "ext", sendMessage } };

    await expect(
      askChannel(contentToBackground)({ kind: "ocr:warm" }, { chrome }),
    ).resolves.toEqual(ok(just({ ok: true })));
    await expect(
      askChannel(backgroundToOffscreen)({ target: "offscreen", kind: "ocr:warm" }, { chrome }),
    ).resolves.toEqual(ok(just({ ok: true })));
    await expect(
      askChannel(offscreenToBackground)(
        {
          target: "background",
          kind: "ocr:progress",
          jobId: asJobId("j1"),
          tabId: 1,
          status: "running",
          progress: 0.5,
          thumb: nothing(),
        },
        { chrome },
      ),
    ).resolves.toEqual(ok(just({ ok: true })));

    expect(sendMessage).toHaveBeenCalledTimes(3);
  });

  it("returns nothing when nobody responded or what came back is not the response of the message", async () => {
    const sendMessage = vi.fn();
    const chrome = { runtime: { id: "ext", sendMessage } };

    for (const received of [
      undefined,
      {},
      { ok: "yes" },
      "ok",
      { kind: "recognized", text: "t" },
    ]) {
      sendMessage.mockResolvedValue(received);
      await expect(
        askChannel(contentToBackground)({ kind: "ocr:warm" }, { chrome }),
      ).resolves.toEqual(ok(nothing()));
      await expect(
        askChannel(contentToBackground)({ kind: "ocr:cancel", jobId: asJobId("j1") }, { chrome }),
      ).resolves.toEqual(ok(nothing()));
      await expect(
        askChannel(backgroundToOffscreen)({ target: "offscreen", kind: "ocr:warm" }, { chrome }),
      ).resolves.toEqual(ok(nothing()));
    }

    sendMessage.mockResolvedValue({ ok: true });
    await expect(
      askChannel(contentToBackground)({ kind: "ocr:cancel", jobId: asJobId("j1") }, { chrome }),
    ).resolves.toEqual(ok(nothing()));
    sendMessage.mockResolvedValue({ ok: true, cancelledCount: 2 });
    await expect(
      askChannel(contentToBackground)({ kind: "ocr:cancel", jobId: asJobId("j1") }, { chrome }),
    ).resolves.toEqual(ok(just({ ok: true, cancelledCount: 2 })));
  });
});
