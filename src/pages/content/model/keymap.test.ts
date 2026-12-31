import { expect, it } from "vitest";
import { asClipId, asJobId, just, nothing } from "../../../shared/model";
import { keydownToMsg } from "./keymap";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";

const c1 = asClipId("clip-1");
const j1 = asJobId("job-1");
const sampleClip = { id: c1, text: "hello", thumb: nothing(), createdAt: 100 };

it("resolves keyboard shortcuts purely across overlay, clipboard, and active-job states", () => {
  const [ov] = updateContent(INITIAL_CONTENT_MODEL, { kind: "Key", msg: { kind: "OpenOverlay" } });
  expect(keydownToMsg(ov, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "CloseOverlay" } }),
  );
  expect(keydownToMsg(ov, "v", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ChangeDir", dir: "h" } }),
  );
  expect(keydownToMsg(ov, "c", false)).toEqual(
    just({ kind: "Key", msg: { kind: "OpenClipboard" } }),
  );
  expect(keydownToMsg(ov, "c", true)).toEqual(nothing());

  const [ovPanel] = updateContent(ov, { kind: "Key", msg: { kind: "OverlayTogglePanel" } });
  expect(keydownToMsg(ovPanel, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "OverlayTogglePanel" } }),
  );

  const [cb] = updateContent(
    { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
    { kind: "Key", msg: { kind: "OpenClipboard" } },
  );
  expect(keydownToMsg(cb, "ArrowDown", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardMoveFocus", delta: 1 } }),
  );
  expect(keydownToMsg(cb, "ArrowUp", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardMoveFocus", delta: -1 } }),
  );
  expect(keydownToMsg(cb, "Enter", false)).toEqual(nothing());
  expect(keydownToMsg(cb, "Enter", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardConfirmSearch" } }),
  );
  const [cbConfirmed, confirmCmds] = updateContent(cb, {
    kind: "Key",
    msg: { kind: "ClipboardConfirmSearch" },
  });
  expect(cbConfirmed.panel.kind === "clipboard" && cbConfirmed.panel.focusedId).toEqual(just(c1));
  expect(confirmCmds).toEqual([
    { kind: "BlurClipboardSearch" },
    { kind: "ScrollFocusedClipIntoView", delayMs: 0 },
  ]);
  const [cbFocused] = updateContent(cb, {
    kind: "Key",
    msg: { kind: "ClipboardMoveFocus", delta: 1 },
  });
  expect(keydownToMsg(cbFocused, "Enter", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardActivateFocused", mode: "copy" } }),
  );
  expect(keydownToMsg(cbFocused, " ", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardActivateFocused", mode: "select" } }),
  );
  expect(keydownToMsg(cbFocused, " ", false, true)).toEqual(nothing());
  expect(keydownToMsg(cbFocused, "p", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardActivateFocused", mode: "preview" } }),
  );
  expect(keydownToMsg(cbFocused, "p", false, true)).toEqual(nothing());
  const [cbSel] = updateContent(cbFocused, {
    kind: "Key",
    msg: { kind: "ClipboardActivateFocused", mode: "select" },
  });
  expect(keydownToMsg(cbSel, "Enter", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardBatchCopy" } }),
  );
  expect(
    updateContent(cbFocused, {
      kind: "Key",
      msg: { kind: "ClipboardActivateFocused", mode: "copy" },
    })[1],
  ).toEqual([{ kind: "CopyClipItem", id: c1, text: "hello" }]);
  expect(keydownToMsg(cb, "s", false)).toEqual(just({ kind: "Key", msg: { kind: "OpenOverlay" } }));
  expect(keydownToMsg(cb, "s", false, true)).toEqual(nothing());
  expect(keydownToMsg(cb, "/", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardFocusSearch" } }),
  );
  expect(keydownToMsg(cb, "/", false, true)).toEqual(nothing());
  expect(keydownToMsg(cb, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "CloseClipboard" } }),
  );
  expect(keydownToMsg(cb, "Escape", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardBlurSearch" } }),
  );
  expect(updateContent(cb, { kind: "Key", msg: { kind: "ClipboardFocusSearch" } })[1]).toEqual([
    { kind: "FocusClipboardSearch" },
  ]);
  expect(updateContent(cb, { kind: "Key", msg: { kind: "ClipboardBlurSearch" } })[1]).toEqual([
    { kind: "BlurClipboardSearch" },
  ]);
  const [cbSearch] = updateContent(cb, {
    kind: "Clipboard",
    msg: { kind: "ChangeSearch", query: "猫" },
  });
  expect(keydownToMsg(cbSearch, "Escape", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardClearSearch" } }),
  );
  const [cbCleared] = updateContent(cbSearch, {
    kind: "Key",
    msg: { kind: "ClipboardClearSearch" },
  });
  expect(cbCleared.panel.kind === "clipboard" && cbCleared.panel.searchQuery).toBe("");
  const [cbPrev] = updateContent(cbSearch, {
    kind: "Clipboard",
    msg: { kind: "TogglePreview", id: c1 },
  });
  expect(keydownToMsg(cbPrev, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardClosePreview" } }),
  );
  const [cbZoom] = updateContent(cbPrev, {
    kind: "Clipboard",
    msg: { kind: "Zoom", src: "img" },
  });
  expect(keydownToMsg(cbZoom, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ClipboardCloseZoom" } }),
  );
  expect(keydownToMsg(cbZoom, "s", false)).toEqual(nothing());

  const [active] = updateContent(INITIAL_CONTENT_MODEL, {
    kind: "CleanPaintReady",
    jobId: j1,
    rect: { x: 0, y: 0, width: 40, height: 40 },
    overlapsToast: false,
  });
  expect(keydownToMsg(active, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "CancelLatestActiveJob" } }),
  );
  expect(keydownToMsg(INITIAL_CONTENT_MODEL, "Escape", false)).toEqual(nothing());
});
