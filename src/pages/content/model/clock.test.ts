import { receivedMsg, backgroundToContent } from "../../../entities/messaging";
import { assert, describe, expect, it } from "vitest";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";
import { isOwnSender } from "../../../shared/api";

const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

describe("content clock", () => {
  it("watches the clock from the moment the clipboard panel opens, and only while it is open", () => {
    const [opened, openCmds] = updateContent(INITIAL_CONTENT_MODEL, {
      kind: "Overlay",
      msg: { kind: "OpenClipboard" },
    });
    expect(openCmds).toEqual([{ kind: "WatchClock", afterMs: 0 }]);
    expect(updateContent(opened, { kind: "Clipboard", msg: { kind: "ClearSearch" } })[1]).toEqual(
      [],
    );

    const [ticked, tickCmds] = updateContent(opened, { kind: "ClockTicked", now: 5000 });
    expect(ticked.now).toBe(5000);
    expect(tickCmds).toEqual([{ kind: "WatchClock", afterMs: 10_000 }]);

    const [closed] = updateContent(ticked, { kind: "Clipboard", msg: { kind: "Close" } });
    const [late, lateCmds] = updateContent(closed, { kind: "ClockTicked", now: 9000 });
    expect(late.now).toBe(9000);
    expect(lateCmds).toEqual([]);

    expect(
      updateContent(closed, {
        kind: "Background",
        msg: receivedMsg(backgroundToContent, { kind: "clipboard:toggle" }, "r1", OWN),
      })[1],
    ).toEqual([
      { kind: "Reply", callNo: "request:r1", response: { ok: true } },
      { kind: "WatchClock", afterMs: 0 },
    ]);
  });
});
