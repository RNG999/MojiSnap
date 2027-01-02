import { expect, it } from "vitest";
import { asClipId, asJobId, just, nothing } from "../../../shared/model";
import { keydownToMsg } from "./keymap";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";

const c1 = asClipId("clip-1");
const j1 = asJobId("job-1");
const sampleClip = { id: c1, text: "hello", thumb: nothing(), createdAt: 100 };

it("resolves keyboard shortcuts purely across overlay, clipboard, and active-job states", () => {
  const [ov] = updateContent(INITIAL_CONTENT_MODEL, {
    kind: "Clipboard",
    msg: { kind: "StartOcr" },
  });
  expect(keydownToMsg(ov, "Escape", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "Close" } }),
  );
  expect(keydownToMsg(ov, "v", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "ChangeWritingMode", writingMode: "h" } }),
  );
  expect(keydownToMsg(ov, "c", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "OpenClipboard" } }),
  );
  expect(keydownToMsg(ov, "c", true)).toEqual(nothing());

  const [ovPanel] = updateContent(ov, { kind: "Overlay", msg: { kind: "TogglePanel" } });
  expect(keydownToMsg(ovPanel, "Escape", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "TogglePanel" } }),
  );

  const [clipboardOpen] = updateContent(
    { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
    { kind: "Overlay", msg: { kind: "OpenClipboard" } },
  );
  expect(keydownToMsg(clipboardOpen, "ArrowDown", false)).toEqual(
    just({ kind: "Key", msg: { kind: "MoveClipCursor", delta: 1 } }),
  );
  expect(keydownToMsg(clipboardOpen, "ArrowUp", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "MoveClipCursor", delta: -1 } }),
  );
  expect(keydownToMsg(clipboardOpen, "Enter", false)).toEqual(nothing());
  expect(keydownToMsg(clipboardOpen, "Enter", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "ConfirmClipboardSearch" } }),
  );
  const [clipboardConfirmed, confirmCmds] = updateContent(clipboardOpen, {
    kind: "Key",
    msg: { kind: "ConfirmClipboardSearch" },
  });
  expect(
    clipboardConfirmed.panel.kind === "clipboard" && clipboardConfirmed.panel.cursorId,
  ).toEqual(just(c1));
  expect(confirmCmds).toEqual([
    { kind: "BlurClipboardSearch" },
    { kind: "ScrollToClipAtCursorAfter", delayMs: 0 },
  ]);
  const [clipboardFocused] = updateContent(clipboardOpen, {
    kind: "Key",
    msg: { kind: "MoveClipCursor", delta: 1 },
  });
  expect(keydownToMsg(clipboardFocused, "Enter", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode: "copy" } }),
  );
  expect(keydownToMsg(clipboardFocused, " ", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode: "select" } }),
  );
  expect(keydownToMsg(clipboardFocused, " ", false, true)).toEqual(nothing());
  expect(keydownToMsg(clipboardFocused, "p", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode: "preview" } }),
  );
  expect(keydownToMsg(clipboardFocused, "p", false, true)).toEqual(nothing());
  const [clipboardSel] = updateContent(clipboardFocused, {
    kind: "Key",
    msg: { kind: "ActivateClipAtCursor", mode: "select" },
  });
  expect(keydownToMsg(clipboardSel, "Enter", false)).toEqual(
    just({ kind: "Clipboard", msg: { kind: "CopySelectedClips" } }),
  );
  expect(
    updateContent(clipboardFocused, {
      kind: "Key",
      msg: { kind: "ActivateClipAtCursor", mode: "copy" },
    })[1],
  ).toEqual([{ kind: "CopyClip", id: c1, text: "hello" }]);
  expect(keydownToMsg(clipboardOpen, "s", false)).toEqual(
    just({ kind: "Clipboard", msg: { kind: "StartOcr" } }),
  );
  expect(keydownToMsg(clipboardOpen, "s", false, true)).toEqual(nothing());
  expect(keydownToMsg(clipboardOpen, "/", false)).toEqual(
    just({ kind: "Key", msg: { kind: "FocusClipboardSearch" } }),
  );
  expect(keydownToMsg(clipboardOpen, "/", false, true)).toEqual(nothing());
  expect(keydownToMsg(clipboardOpen, "Escape", false)).toEqual(
    just({ kind: "Clipboard", msg: { kind: "Close" } }),
  );
  expect(keydownToMsg(clipboardOpen, "Escape", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "BlurClipboardSearch" } }),
  );
  expect(
    updateContent(clipboardOpen, { kind: "Key", msg: { kind: "FocusClipboardSearch" } })[1],
  ).toEqual([{ kind: "FocusClipboardSearch" }]);
  expect(
    updateContent(clipboardOpen, { kind: "Key", msg: { kind: "BlurClipboardSearch" } })[1],
  ).toEqual([{ kind: "BlurClipboardSearch" }]);
  const [clipboardSearch] = updateContent(clipboardOpen, {
    kind: "Clipboard",
    msg: { kind: "ChangeSearch", query: "猫" },
  });
  expect(keydownToMsg(clipboardSearch, "Escape", false, true)).toEqual(
    just({ kind: "Clipboard", msg: { kind: "ClearSearch" } }),
  );
  const [clipboardCleared] = updateContent(clipboardSearch, {
    kind: "Clipboard",
    msg: { kind: "ClearSearch" },
  });
  expect(clipboardCleared.panel.kind === "clipboard" && clipboardCleared.panel.searchQuery).toBe(
    "",
  );
  const [clipboardPrev] = updateContent(clipboardSearch, {
    kind: "Clipboard",
    msg: { kind: "TogglePreview", id: c1 },
  });
  expect(keydownToMsg(clipboardPrev, "Escape", false)).toEqual(
    just({ kind: "Clipboard", msg: { kind: "ClosePreview" } }),
  );
  const [clipboardZoom] = updateContent(clipboardPrev, {
    kind: "Clipboard",
    msg: { kind: "Zoom", src: "img" },
  });
  expect(keydownToMsg(clipboardZoom, "Escape", false)).toEqual(
    just({ kind: "Clipboard", msg: { kind: "CloseZoom" } }),
  );
  expect(keydownToMsg(clipboardZoom, "s", false)).toEqual(nothing());

  const [active] = updateContent(INITIAL_CONTENT_MODEL, {
    kind: "RepaintedWithoutExtensionUi",
    jobId: j1,
    rect: { x: 0, y: 0, width: 40, height: 40 },
    overlapsToast: false,
  });
  expect(keydownToMsg(active, "Escape", false)).toEqual(
    just({ kind: "Key", msg: { kind: "CancelLatestActiveJob" } }),
  );
  expect(keydownToMsg(INITIAL_CONTENT_MODEL, "Escape", false)).toEqual(nothing());
});
