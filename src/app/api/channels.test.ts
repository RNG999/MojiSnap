import { describe, expect, it, vi } from "vitest";
import { asJobId, just, nothing } from "../../shared/model";
import {
  backgroundToOffscreen,
  contentToBackground,
  offscreenToBackground,
} from "../../entities/messaging";
import { sendMsg } from "./channels";

describe("typed session channels", () => {
  it("forwards ContentToBackground, BackgroundToOffscreen, and OffscreenToBackground messages through chrome.runtime.sendMessage", async () => {
    const sendMessage = vi.fn().mockResolvedValue({ ok: true });
    const chrome = { runtime: { id: "ext", sendMessage } };

    await expect(sendMsg(contentToBackground, chrome, { kind: "ocr:warm" })).resolves.toEqual(
      just({ ok: true }),
    );
    await expect(
      sendMsg(backgroundToOffscreen, chrome, { target: "offscreen", kind: "ocr:warm" }),
    ).resolves.toEqual(just({ ok: true }));
    await expect(
      sendMsg(offscreenToBackground, chrome, {
        target: "background",
        kind: "ocr:progress",
        jobId: asJobId("j1"),
        tabId: 1,
        status: "running",
        progress: 0.5,
        thumb: nothing(),
      }),
    ).resolves.toEqual(just({ ok: true }));

    expect(sendMessage).toHaveBeenCalledTimes(3);
  });

  it("returns nothing when nobody answered or the answer is not the response of the message", async () => {
    const sendMessage = vi.fn();
    const chrome = { runtime: { id: "ext", sendMessage } };

    for (const answer of [undefined, {}, { ok: "yes" }, "ok", { kind: "ok", text: "t" }]) {
      sendMessage.mockResolvedValue(answer);
      await expect(sendMsg(contentToBackground, chrome, { kind: "ocr:warm" })).resolves.toEqual(
        nothing(),
      );
      await expect(
        sendMsg(contentToBackground, chrome, { kind: "ocr:cancel", jobId: asJobId("j1") }),
      ).resolves.toEqual(nothing());
      await expect(
        sendMsg(backgroundToOffscreen, chrome, { target: "offscreen", kind: "ocr:warm" }),
      ).resolves.toEqual(nothing());
    }

    sendMessage.mockResolvedValue({ ok: true });
    await expect(
      sendMsg(contentToBackground, chrome, { kind: "ocr:cancel", jobId: asJobId("j1") }),
    ).resolves.toEqual(nothing());
    sendMessage.mockResolvedValue({ ok: true, cancelledCount: 2 });
    await expect(
      sendMsg(contentToBackground, chrome, { kind: "ocr:cancel", jobId: asJobId("j1") }),
    ).resolves.toEqual(just({ ok: true, cancelledCount: 2 }));
  });
});
