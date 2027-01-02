import { expect, it } from "vitest";
import { asClipId, asJobId, just, nothing } from "../../../shared/model";
import { keydownToMsg } from "./keymap";
import { INITIAL_CONTENT_MODEL } from "./state";
import { updateContent } from "./update";

const c1 = asClipId("clip-1");
const j1 = asJobId("job-1");
const sampleClip = {
  id: c1,
  text: "hello",
  thumb: nothing(),
  createdAt: 100,
  extractedText: nothing(),
};

it("resolves keyboard shortcuts purely across overlay, clip panel, and active-job states", () => {
  const [ov] = updateContent(INITIAL_CONTENT_MODEL, {
    kind: "ClipPanel",
    msg: { kind: "StartOcr" },
  });
  expect(keydownToMsg(ov, "Escape", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "Close" } }),
  );
  expect(keydownToMsg(ov, "v", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "ChangeWritingMode", writingMode: "h" } }),
  );
  expect(keydownToMsg(ov, "c", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "OpenClipPanel" } }),
  );
  expect(keydownToMsg(ov, "c", true)).toEqual(nothing());

  const [ovPanel] = updateContent(ov, { kind: "Overlay", msg: { kind: "TogglePanel" } });
  expect(keydownToMsg(ovPanel, "Escape", false)).toEqual(
    just({ kind: "Overlay", msg: { kind: "TogglePanel" } }),
  );

  const [clipPanelOpen] = updateContent(
    { ...INITIAL_CONTENT_MODEL, clips: [sampleClip] },
    { kind: "Overlay", msg: { kind: "OpenClipPanel" } },
  );
  expect(keydownToMsg(clipPanelOpen, "ArrowDown", false)).toEqual(
    just({ kind: "Key", msg: { kind: "MoveClipCursor", delta: 1 } }),
  );
  expect(keydownToMsg(clipPanelOpen, "ArrowUp", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "MoveClipCursor", delta: -1 } }),
  );
  expect(keydownToMsg(clipPanelOpen, "Enter", false)).toEqual(nothing());
  expect(keydownToMsg(clipPanelOpen, "Enter", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "ConfirmClipSearch" } }),
  );
  const [clipPanelConfirmed, confirmCmds] = updateContent(clipPanelOpen, {
    kind: "Key",
    msg: { kind: "ConfirmClipSearch" },
  });
  expect(clipPanelConfirmed.panel.kind === "clips" && clipPanelConfirmed.panel.cursorId).toEqual(
    just(c1),
  );
  expect(confirmCmds).toEqual([
    { kind: "BlurClipSearch" },
    { kind: "ScrollToClipAtCursorAfter", delayMs: 0 },
  ]);
  const [clipPanelFocused] = updateContent(clipPanelOpen, {
    kind: "Key",
    msg: { kind: "MoveClipCursor", delta: 1 },
  });
  expect(keydownToMsg(clipPanelFocused, "Enter", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode: "copy" } }),
  );
  expect(keydownToMsg(clipPanelFocused, " ", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode: "select" } }),
  );
  expect(keydownToMsg(clipPanelFocused, " ", false, true)).toEqual(nothing());
  expect(keydownToMsg(clipPanelFocused, "p", false)).toEqual(
    just({ kind: "Key", msg: { kind: "ActivateClipAtCursor", mode: "preview" } }),
  );
  expect(keydownToMsg(clipPanelFocused, "p", false, true)).toEqual(nothing());
  const [clipSel] = updateContent(clipPanelFocused, {
    kind: "Key",
    msg: { kind: "ActivateClipAtCursor", mode: "select" },
  });
  expect(keydownToMsg(clipSel, "Enter", false)).toEqual(
    just({ kind: "ClipPanel", msg: { kind: "CopySelectedClips" } }),
  );
  expect(
    updateContent(clipPanelFocused, {
      kind: "Key",
      msg: { kind: "ActivateClipAtCursor", mode: "copy" },
    })[1],
  ).toEqual([{ kind: "CopyClip", id: c1, text: "hello" }]);
  expect(keydownToMsg(clipPanelOpen, "s", false)).toEqual(
    just({ kind: "ClipPanel", msg: { kind: "StartOcr" } }),
  );
  expect(keydownToMsg(clipPanelOpen, "s", false, true)).toEqual(nothing());
  expect(keydownToMsg(clipPanelOpen, "/", false)).toEqual(
    just({ kind: "Key", msg: { kind: "FocusClipSearch" } }),
  );
  expect(keydownToMsg(clipPanelOpen, "/", false, true)).toEqual(nothing());
  expect(keydownToMsg(clipPanelOpen, "Escape", false)).toEqual(
    just({ kind: "ClipPanel", msg: { kind: "Close" } }),
  );
  expect(keydownToMsg(clipPanelOpen, "Escape", false, true)).toEqual(
    just({ kind: "Key", msg: { kind: "BlurClipSearch" } }),
  );
  expect(
    updateContent(clipPanelOpen, { kind: "Key", msg: { kind: "FocusClipSearch" } })[1],
  ).toEqual([{ kind: "FocusClipSearch" }]);
  expect(updateContent(clipPanelOpen, { kind: "Key", msg: { kind: "BlurClipSearch" } })[1]).toEqual(
    [{ kind: "BlurClipSearch" }],
  );
  const [clipSearch] = updateContent(clipPanelOpen, {
    kind: "ClipPanel",
    msg: { kind: "ChangeSearch", query: "猫" },
  });
  expect(keydownToMsg(clipSearch, "Escape", false, true)).toEqual(
    just({ kind: "ClipPanel", msg: { kind: "ClearSearch" } }),
  );
  const [clipPanelCleared] = updateContent(clipSearch, {
    kind: "ClipPanel",
    msg: { kind: "ClearSearch" },
  });
  expect(clipPanelCleared.panel.kind === "clips" && clipPanelCleared.panel.searchQuery).toBe("");
  const [clipPrev] = updateContent(clipSearch, {
    kind: "ClipPanel",
    msg: { kind: "TogglePreview", id: c1 },
  });
  expect(keydownToMsg(clipPrev, "Escape", false)).toEqual(
    just({ kind: "ClipPanel", msg: { kind: "ClosePreview" } }),
  );
  const [clipZoom] = updateContent(clipPrev, {
    kind: "ClipPanel",
    msg: { kind: "Zoom", src: "img" },
  });
  expect(keydownToMsg(clipZoom, "Escape", false)).toEqual(
    just({ kind: "ClipPanel", msg: { kind: "CloseZoom" } }),
  );
  expect(keydownToMsg(clipZoom, "s", false)).toEqual(nothing());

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
