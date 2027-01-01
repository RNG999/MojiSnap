import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import { describe, expect, it } from "vitest";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";

describe("content clock", () => {
  it("watches the clock from the moment the clipboard panel opens, and only while it is open", () => {
    const [opened, openCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Key",
      msg: { kind: "OpenClipboard" },
    });
    expect(openCmds).toEqual([{ kind: "WatchClock", afterMs: 0 }]);
    expect(
      updateContent(opened, { kind: "Key", msg: { kind: "ClipboardClearSearch" } })[1],
    ).toEqual([]);

    const [ticked, tickCmds] = updateContent(opened, { kind: "ClockTicked", now: 5000 });
    expect(ticked.now).toBe(5000);
    expect(tickCmds).toEqual([{ kind: "WatchClock", afterMs: 10_000 }]);

    const [closed] = updateContent(ticked, { kind: "Key", msg: { kind: "CloseClipboard" } });
    const [late, lateCmds] = updateContent(closed, { kind: "ClockTicked", now: 9000 });
    expect(late.now).toBe(9000);
    expect(lateCmds).toEqual([]);

    expect(
      updateContent(closed, {
        kind: "Background",
        msg: receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1"),
      })[1],
    ).toEqual([
      { kind: "Reply", callNo: "request:r1", response: { ok: true } },
      { kind: "WatchClock", afterMs: 0 },
    ]);
  });
});
