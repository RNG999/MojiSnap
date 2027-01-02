import { describe, expect, it } from "vitest";
import type { ClipItem } from "../../../entities/clip";
import { asClipId, just, nothing } from "../../../shared/model";
import {
  activateClipAtCursor,
  startCopySelectedClips,
  blurClipSearch,
  expireSelectedClipsCopiedMark,
  expireClipCopiedMark,
  clearClipSearch,
  clearClipSelection,
  closeClipPreview,
  closeClipZoom,
  finishClipRemoval,
  confirmClipSearch,
  startCopyClip,
  setClipCursor,
  focusClipSearch,
  markSelectedClipsCopied,
  markClipCopied,
  moveClipCursor,
  setClipSearch,
  startDeleteClip,
  toggleClipPreview,
  toggleClipSelect,
  zoomClipThumbnail,
} from "./clipPanel";
import { INITIAL_CLIP_PANEL, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";

const c1 = asClipId("clip-1");
const c2 = asClipId("clip-2");
const c3 = asClipId("clip-3");

const firstItem: ClipItem = {
  id: c1,
  text: "最初のテキスト",
  thumb: nothing(),
  createdAt: 100,
  extractedText: nothing(),
};
const items: readonly ClipItem[] = [
  firstItem,
  { id: c2, text: "次のテキスト", thumb: nothing(), createdAt: 200, extractedText: nothing() },
  { id: c3, text: "", thumb: nothing(), createdAt: 300, extractedText: nothing() },
];

const openClipPanelModel: ContentModel = {
  ...INITIAL_CONTENT_MODEL,
  panel: INITIAL_CLIP_PANEL,
  clips: items,
};

describe("content clip panel transitions", () => {
  it("preserves selection order, toggles deselection, and joins batch copy with configured separator", () => {
    const [m1] = toggleClipSelect(openClipPanelModel, c2);
    const [m2] = toggleClipSelect(m1, c1);
    const [, cmdsBlank] = startCopySelectedClips(m2);
    expect(cmdsBlank).toEqual([
      { kind: "CopySelectedClips", text: "次のテキスト\n\n最初のテキスト" },
    ]);

    const [, cmdsNewline] = startCopySelectedClips({ ...m2, copySepId: "newline" });
    expect(cmdsNewline).toEqual([
      { kind: "CopySelectedClips", text: "次のテキスト\n最初のテキスト" },
    ]);

    // Deselecting c2 leaves only c1
    const [mDeselected] = toggleClipSelect(m2, c2);
    expect(mDeselected.panel.kind === "clips" && mDeselected.panel.selectedIds).toEqual([c1]);

    // Stale or empty-text selections emit no command
    const [mEmptyText] = toggleClipSelect(openClipPanelModel, c3);
    expect(startCopySelectedClips(mEmptyText)[1]).toEqual([]);

    const [mCleared] = clearClipSelection(m2);
    expect(mCleared.panel.kind === "clips" && mCleared.panel.selectedIds).toEqual([]);
    expect(startCopySelectedClips(mCleared)[1]).toEqual([]);
  });

  it("handles preview, copy-one, batch-copied, and image zoom states", () => {
    const [m1] = toggleClipPreview(openClipPanelModel, c1);
    expect(m1.panel.kind === "clips" && m1.panel.preview).toEqual(
      just({ id: c1, draft: nothing() }),
    );
    // Toggling same id closes preview
    const [m1Closed] = toggleClipPreview(m1, c1);
    expect(m1Closed.panel.kind === "clips" && m1Closed.panel.preview).toEqual(nothing());
    // Explicit close clears preview
    const [m1ExplicitClose] = closeClipPreview(m1);
    expect(m1ExplicitClose.panel.kind === "clips" && m1ExplicitClose.panel.preview).toEqual(
      nothing(),
    );

    const [, copyCmds] = startCopyClip(openClipPanelModel, firstItem);
    expect(copyCmds).toEqual([{ kind: "CopyClip", id: c1, text: "最初のテキスト" }]);

    const [mCopied, copiedCmds] = markClipCopied(openClipPanelModel, c1);
    expect(copiedCmds).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 1100,
        scope: `copied:${c1}`,
        msg: { kind: "ClipCopiedMarkExpired", id: c1 },
      },
    ]);
    expect(mCopied.panel.kind === "clips" && mCopied.panel.copiedId).toEqual(just(c1));
    // Mismatched id does not clear copiedId
    const [mStillCopied] = expireClipCopiedMark(mCopied, c2);
    expect(mStillCopied.panel.kind === "clips" && mStillCopied.panel.copiedId).toEqual(just(c1));
    const [mClearedCopy] = expireClipCopiedMark(mCopied, c1);
    expect(mClearedCopy.panel.kind === "clips" && mClearedCopy.panel.copiedId).toEqual(nothing());

    const [mBatch, batchCmds] = markSelectedClipsCopied(openClipPanelModel, 42);
    expect(batchCmds).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 1400,
        scope: "copied:batch",
        msg: { kind: "SelectedClipsCopiedMarkExpired" },
      },
    ]);
    expect(mBatch.panel.kind === "clips" && mBatch.panel.batchCopiedChars).toEqual(just(42));
    const [mBatchCleared] = expireSelectedClipsCopiedMark(mBatch);
    expect(mBatchCleared.panel.kind === "clips" && mBatchCleared.panel.batchCopiedChars).toEqual(
      nothing(),
    );

    const [mZoom] = zoomClipThumbnail(openClipPanelModel, "data:image/png;base64,AA==");
    expect(mZoom.panel.kind === "clips" && mZoom.panel.zoomedThumbnail).toEqual(
      just("data:image/png;base64,AA=="),
    );
    const [mZoomClosed] = closeClipZoom(mZoom);
    expect(mZoomClosed.panel.kind === "clips" && mZoomClosed.panel.zoomedThumbnail).toEqual(
      nothing(),
    );
  });

  it("deduplicates removingIds and commits delete cleanly for open and closed panels", () => {
    const [mSel] = toggleClipSelect(openClipPanelModel, c1);
    const [mPrev] = toggleClipPreview(mSel, c1);
    const [m2, delCmds] = startDeleteClip(mPrev, c1);
    expect(delCmds).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 140,
        scope: `clip:${c1}`,
        msg: { kind: "ClipRemovalAnimationFinished", id: c1 },
      },
    ]);
    const [m2Dup] = startDeleteClip(m2, c1);
    expect(m2Dup.panel.kind === "clips" && m2Dup.panel.removingIds).toEqual([c1]);

    const [m3, commitCmds] = finishClipRemoval(m2, c1);
    expect(m3.clips.map((c) => c.id)).toEqual([c2, c3]);
    expect(m3.panel.kind === "clips" && m3.panel.removingIds).toEqual([]);
    expect(m3.panel.kind === "clips" && m3.panel.selectedIds).toEqual([]);
    expect(m3.panel.kind === "clips" && m3.panel.preview).toEqual(nothing());
    expect(commitCmds).toEqual([{ kind: "clips:delete", id: c1 }]);

    // Preserves unrelated preview on finishClipRemoval
    const [mOtherPrev] = toggleClipPreview(openClipPanelModel, c2);
    const [mAfterC1] = finishClipRemoval(mOtherPrev, c1);
    expect(mAfterC1.panel.kind === "clips" && mAfterC1.panel.preview).toEqual(
      just({ id: c2, draft: nothing() }),
    );

    // Commit delete when panel is closed still deletes clip and sends message
    const closedWithClips: ContentModel = { ...INITIAL_CONTENT_MODEL, clips: items };
    const [mClosedDel, closedCmds] = finishClipRemoval(closedWithClips, c1);
    expect(mClosedDel.clips.map((c) => c.id)).toEqual([c2, c3]);
    expect(mClosedDel.panel.kind).toBe("closed");
    expect(closedCmds).toEqual([{ kind: "clips:delete", id: c1 }]);
  });

  it("updates and clears the clip search query while preserving selection", () => {
    const [mSel] = toggleClipSelect(openClipPanelModel, c1);
    const [mSearch] = setClipSearch(mSel, "最初");
    expect(mSearch.panel.kind === "clips" && mSearch.panel.searchQuery).toBe("最初");
    expect(mSearch.panel.kind === "clips" && mSearch.panel.selectedIds).toEqual([c1]);

    const [mCleared] = clearClipSearch(mSearch);
    expect(mCleared.panel.kind === "clips" && mCleared.panel.searchQuery).toBe("");
    expect(mCleared.panel.kind === "clips" && mCleared.panel.selectedIds).toEqual([c1]);
    // Clearing already-empty search returns same model
    expect(clearClipSearch(mCleared)[0]).toBe(mCleared);
  });

  it("drops focus on a clip that no longer exists when clearing an empty search or deleting another clip", () => {
    const [mStale] = setClipCursor(openClipPanelModel, asClipId("clip-gone"));
    const [mCleared] = clearClipSearch(mStale);
    expect(mCleared.panel.kind === "clips" && mCleared.panel.cursorId).toEqual(nothing());
    const [mDeleted] = finishClipRemoval(mStale, c1);
    expect(mDeleted.panel.kind === "clips" && mDeleted.panel.cursorId).toEqual(nothing());
  });

  it("moves focus with ↑/↓ from newest (bottom), confirms search with Enter, and reconciles on search/delete", () => {
    // From nothing(), both ↓ and ↑ start at newest (bottom-most: c3) and blur/scroll
    const [mInitDown, downCmds] = moveClipCursor(openClipPanelModel, 1);
    expect(mInitDown.panel.kind === "clips" && mInitDown.panel.cursorId).toEqual(just(c3));
    expect(downCmds).toEqual([
      { kind: "BlurClipSearch" },
      { kind: "ScrollToClipAtCursorAfter", delayMs: 0 },
    ]);
    const [mInitUp] = moveClipCursor(openClipPanelModel, -1);
    expect(mInitUp.panel.kind === "clips" && mInitUp.panel.cursorId).toEqual(just(c3));

    // ↑ moves upward: c3 -> c2 -> c1, clamped at top (c1)
    const [mUp1] = moveClipCursor(mInitUp, -1);
    expect(mUp1.panel.kind === "clips" && mUp1.panel.cursorId).toEqual(just(c2));
    const [mUp2] = moveClipCursor(mUp1, -1);
    expect(mUp2.panel.kind === "clips" && mUp2.panel.cursorId).toEqual(just(c1));
    const [mClampTop] = moveClipCursor(mUp2, -1);
    expect(mClampTop.panel.kind === "clips" && mClampTop.panel.cursorId).toEqual(just(c1));
    // ↓ moves downward: c1 -> c2 -> c3, clamped at bottom (c3)
    const [mClampBottom] = moveClipCursor(mInitUp, 1);
    expect(mClampBottom.panel.kind === "clips" && mClampBottom.panel.cursorId).toEqual(just(c3));

    // Activate copy / preview / select on the clip at the cursor (c2)
    const [, copyCmds] = activateClipAtCursor(mUp1, "copy");
    expect(copyCmds).toEqual([{ kind: "CopyClip", id: c2, text: "次のテキスト" }]);
    const [mPrev] = activateClipAtCursor(mUp1, "preview");
    expect(mPrev.panel.kind === "clips" && mPrev.panel.preview).toEqual(
      just({ id: c2, draft: nothing() }),
    );
    const [mSel, selCmds] = activateClipAtCursor(mUp1, "select");
    expect(mSel.panel.kind === "clips" && mSel.panel.selectedIds).toEqual([c2]);
    expect(selCmds).toEqual([{ kind: "ScrollToClipAtCursorAfter", delayMs: 200 }]);
    const [mUnsel, unselCmds] = activateClipAtCursor(mSel, "select");
    expect(mUnsel.panel.kind === "clips" && mUnsel.panel.selectedIds).toEqual([]);
    expect(unselCmds).toEqual([]);

    // Search filtering out the clip at the cursor clears cursorId; confirmClipSearch puts the cursor on the latest match
    const [mFiltered] = setClipSearch(mUp1, "最初");
    expect(mFiltered.panel.kind === "clips" && mFiltered.panel.cursorId).toEqual(nothing());
    const [mConfirmed, confirmCmds] = confirmClipSearch(mFiltered);
    expect(mConfirmed.panel.kind === "clips" && mConfirmed.panel.cursorId).toEqual(just(c1));
    expect(confirmCmds).toEqual([
      { kind: "BlurClipSearch" },
      { kind: "ScrollToClipAtCursorAfter", delayMs: 0 },
    ]);

    // Focus item directly via row click blurs search and sets cursorId
    const [mCursorByClick, clickCursorCmds] = setClipCursor(openClipPanelModel, c2);
    expect(mCursorByClick.panel.kind === "clips" && mCursorByClick.panel.cursorId).toEqual(
      just(c2),
    );
    expect(clickCursorCmds).toEqual([{ kind: "BlurClipSearch" }]);

    // Deleting the clip at the cursor clears cursorId
    const [mDeleted] = finishClipRemoval(mUp2, c1);
    expect(mDeleted.panel.kind === "clips" && mDeleted.panel.cursorId).toEqual(nothing());

    // Empty list blurs search and clears focus; closed panel is no-op
    const emptyOpen: ContentModel = { ...INITIAL_CONTENT_MODEL, panel: INITIAL_CLIP_PANEL };
    expect(moveClipCursor(emptyOpen, 1)).toEqual([emptyOpen, [{ kind: "BlurClipSearch" }]]);
    expect(confirmClipSearch(emptyOpen)).toEqual([emptyOpen, [{ kind: "BlurClipSearch" }]]);
    expect(activateClipAtCursor(emptyOpen, "copy")).toEqual([emptyOpen, []]);
    expect(setClipCursor(INITIAL_CONTENT_MODEL, c1)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(moveClipCursor(INITIAL_CONTENT_MODEL, 1)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(confirmClipSearch(INITIAL_CONTENT_MODEL)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(activateClipAtCursor(INITIAL_CONTENT_MODEL, "copy")).toEqual([
      INITIAL_CONTENT_MODEL,
      [],
    ]);
  });

  it("returns unchanged model with no commands when clip panel is closed", () => {
    const closed = INITIAL_CONTENT_MODEL;
    expect(setClipSearch(closed, "q")).toEqual([closed, []]);
    expect(clearClipSearch(closed)).toEqual([closed, []]);
    expect(focusClipSearch(closed)).toEqual([closed, []]);
    expect(blurClipSearch(closed)).toEqual([closed, []]);
    expect(toggleClipSelect(closed, c1)).toEqual([closed, []]);
    expect(clearClipSelection(closed)).toEqual([closed, []]);
    expect(toggleClipPreview(closed, c1)).toEqual([closed, []]);
    expect(closeClipPreview(closed)).toEqual([closed, []]);
    expect(markClipCopied(closed, c1)).toEqual([closed, []]);
    expect(expireClipCopiedMark(closed, c1)).toEqual([closed, []]);
    expect(startCopySelectedClips(closed)).toEqual([closed, []]);
    expect(markSelectedClipsCopied(closed, 5)).toEqual([closed, []]);
    expect(expireSelectedClipsCopiedMark(closed)).toEqual([closed, []]);
    expect(startDeleteClip(closed, c1)).toEqual([closed, []]);
    expect(zoomClipThumbnail(closed, "x")).toEqual([closed, []]);
    expect(closeClipZoom(closed)).toEqual([closed, []]);
  });
});
