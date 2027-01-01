import { describe, expect, it } from "vitest";
import type { ClipItem } from "../../../entities/clip";
import { asClipId, just, nothing } from "../../../shared/model";
import {
  activateFocusedClip,
  batchCopyClipboard,
  blurClipboardSearch,
  clearClipboardBatchCopied,
  clearClipboardCopiedOne,
  clearClipboardSearch,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  commitDeleteClip,
  confirmClipboardSearch,
  copyClipboardOne,
  focusClipboardItem,
  focusClipboardSearch,
  markClipboardBatchCopied,
  markClipboardCopiedOne,
  moveClipboardFocus,
  setClipboardSearch,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
  zoomClipboardThumbnail,
} from "./clipboard";
import { INITIAL_CLIPBOARD_PANEL, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";

const c1 = asClipId("clip-1");
const c2 = asClipId("clip-2");
const c3 = asClipId("clip-3");

const firstItem: ClipItem = { id: c1, text: "最初のテキスト", thumb: nothing(), createdAt: 100 };
const items: readonly ClipItem[] = [
  firstItem,
  { id: c2, text: "次のテキスト", thumb: nothing(), createdAt: 200 },
  { id: c3, text: "", thumb: nothing(), createdAt: 300 },
];

const openClipboardModel: ContentModel = {
  ...INITIAL_CONTENT_MODEL,
  panel: INITIAL_CLIPBOARD_PANEL,
  clips: items,
};

describe("content clipboard transitions", () => {
  it("preserves selection order, toggles deselection, and joins batch copy with configured separator", () => {
    const [m1] = toggleClipboardSelect(openClipboardModel, c2);
    const [m2] = toggleClipboardSelect(m1, c1);
    const [, cmdsBlank] = batchCopyClipboard(m2);
    expect(cmdsBlank).toEqual([{ kind: "CopyBatchClips", text: "次のテキスト\n\n最初のテキスト" }]);

    const [, cmdsNewline] = batchCopyClipboard({ ...m2, copySepId: "newline" });
    expect(cmdsNewline).toEqual([{ kind: "CopyBatchClips", text: "次のテキスト\n最初のテキスト" }]);

    // Deselecting c2 leaves only c1
    const [mDeselected] = toggleClipboardSelect(m2, c2);
    expect(mDeselected.panel.kind === "clipboard" && mDeselected.panel.selectedIds).toEqual([c1]);

    // Stale or empty-text selections emit no command
    const [mEmptyText] = toggleClipboardSelect(openClipboardModel, c3);
    expect(batchCopyClipboard(mEmptyText)[1]).toEqual([]);

    const [mCleared] = clearClipboardSelection(m2);
    expect(mCleared.panel.kind === "clipboard" && mCleared.panel.selectedIds).toEqual([]);
    expect(batchCopyClipboard(mCleared)[1]).toEqual([]);
  });

  it("handles preview, copy-one, batch-copied, and image zoom states", () => {
    const [m1] = toggleClipboardPreview(openClipboardModel, c1);
    expect(m1.panel.kind === "clipboard" && m1.panel.previewId).toEqual(just(c1));
    // Toggling same id closes preview
    const [m1Closed] = toggleClipboardPreview(m1, c1);
    expect(m1Closed.panel.kind === "clipboard" && m1Closed.panel.previewId).toEqual(nothing());
    // Explicit close clears preview
    const [m1ExplicitClose] = closeClipboardPreview(m1);
    expect(m1ExplicitClose.panel.kind === "clipboard" && m1ExplicitClose.panel.previewId).toEqual(
      nothing(),
    );

    const [, copyCmds] = copyClipboardOne(openClipboardModel, firstItem);
    expect(copyCmds).toEqual([{ kind: "CopyClipItem", id: c1, text: "最初のテキスト" }]);

    const [mCopied, copiedCmds] = markClipboardCopiedOne(openClipboardModel, c1);
    expect(copiedCmds).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 1100,
        scope: `copied:${c1}`,
        msg: { kind: "ClipboardClearCopiedOne", id: c1 },
      },
    ]);
    expect(mCopied.panel.kind === "clipboard" && mCopied.panel.copiedId).toEqual(just(c1));
    // Mismatched id does not clear copiedId
    const [mStillCopied] = clearClipboardCopiedOne(mCopied, c2);
    expect(mStillCopied.panel.kind === "clipboard" && mStillCopied.panel.copiedId).toEqual(
      just(c1),
    );
    const [mClearedCopy] = clearClipboardCopiedOne(mCopied, c1);
    expect(mClearedCopy.panel.kind === "clipboard" && mClearedCopy.panel.copiedId).toEqual(
      nothing(),
    );

    const [mBatch, batchCmds] = markClipboardBatchCopied(openClipboardModel, 42);
    expect(batchCmds).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 1400,
        scope: "copied:batch",
        msg: { kind: "ClipboardClearBatchCopied" },
      },
    ]);
    expect(mBatch.panel.kind === "clipboard" && mBatch.panel.batchCopiedChars).toEqual(just(42));
    const [mBatchCleared] = clearClipboardBatchCopied(mBatch);
    expect(
      mBatchCleared.panel.kind === "clipboard" && mBatchCleared.panel.batchCopiedChars,
    ).toEqual(nothing());

    const [mZoom] = zoomClipboardThumbnail(openClipboardModel, "data:image/png;base64,AA==");
    expect(mZoom.panel.kind === "clipboard" && mZoom.panel.zoomedThumbnail).toEqual(
      just("data:image/png;base64,AA=="),
    );
    const [mZoomClosed] = closeClipboardZoom(mZoom);
    expect(mZoomClosed.panel.kind === "clipboard" && mZoomClosed.panel.zoomedThumbnail).toEqual(
      nothing(),
    );
  });

  it("deduplicates removingIds and commits delete cleanly for open and closed panels", () => {
    const [mSel] = toggleClipboardSelect(openClipboardModel, c1);
    const [mPrev] = toggleClipboardPreview(mSel, c1);
    const [m2, delCmds] = startDeleteClip(mPrev, c1);
    expect(delCmds).toEqual([
      {
        kind: "DispatchAfter",
        delayMs: 140,
        scope: `clip:${c1}`,
        msg: { kind: "DeleteClipCommitted", id: c1 },
      },
    ]);
    const [m2Dup] = startDeleteClip(m2, c1);
    expect(m2Dup.panel.kind === "clipboard" && m2Dup.panel.removingIds).toEqual([c1]);

    const [m3, commitCmds] = commitDeleteClip(m2, c1);
    expect(m3.clips.map((c) => c.id)).toEqual([c2, c3]);
    expect(m3.panel.kind === "clipboard" && m3.panel.removingIds).toEqual([]);
    expect(m3.panel.kind === "clipboard" && m3.panel.selectedIds).toEqual([]);
    expect(m3.panel.kind === "clipboard" && m3.panel.previewId).toEqual(nothing());
    expect(commitCmds).toEqual([
      { kind: "SendRuntimeMessage", message: { kind: "clips:delete", id: c1 } },
    ]);

    // Preserves unrelated previewId on commitDeleteClip
    const [mOtherPrev] = toggleClipboardPreview(openClipboardModel, c2);
    const [mAfterC1] = commitDeleteClip(mOtherPrev, c1);
    expect(mAfterC1.panel.kind === "clipboard" && mAfterC1.panel.previewId).toEqual(just(c2));

    // Commit delete when panel is closed still deletes clip and sends message
    const closedWithClips: ContentModel = { ...INITIAL_CONTENT_MODEL, clips: items };
    const [mClosedDel, closedCmds] = commitDeleteClip(closedWithClips, c1);
    expect(mClosedDel.clips.map((c) => c.id)).toEqual([c2, c3]);
    expect(mClosedDel.panel.kind).toBe("closed");
    expect(closedCmds).toEqual([
      { kind: "SendRuntimeMessage", message: { kind: "clips:delete", id: c1 } },
    ]);
  });

  it("updates and clears clipboard searchQuery while preserving selection", () => {
    const [mSel] = toggleClipboardSelect(openClipboardModel, c1);
    const [mSearch] = setClipboardSearch(mSel, "最初");
    expect(mSearch.panel.kind === "clipboard" && mSearch.panel.searchQuery).toBe("最初");
    expect(mSearch.panel.kind === "clipboard" && mSearch.panel.selectedIds).toEqual([c1]);

    const [mCleared] = clearClipboardSearch(mSearch);
    expect(mCleared.panel.kind === "clipboard" && mCleared.panel.searchQuery).toBe("");
    expect(mCleared.panel.kind === "clipboard" && mCleared.panel.selectedIds).toEqual([c1]);
    // Clearing already-empty search returns same model
    expect(clearClipboardSearch(mCleared)[0]).toBe(mCleared);
  });

  it("drops focus on a clip that no longer exists when clearing an empty search or deleting another clip", () => {
    const [mStale] = focusClipboardItem(openClipboardModel, asClipId("clip-gone"));
    const [mCleared] = clearClipboardSearch(mStale);
    expect(mCleared.panel.kind === "clipboard" && mCleared.panel.focusedId).toEqual(nothing());
    const [mDeleted] = commitDeleteClip(mStale, c1);
    expect(mDeleted.panel.kind === "clipboard" && mDeleted.panel.focusedId).toEqual(nothing());
  });

  it("moves focus with ↑/↓ from newest (bottom), confirms search with Enter, and reconciles on search/delete", () => {
    // From nothing(), both ↓ and ↑ start at newest (bottom-most: c3) and blur/scroll
    const [mInitDown, downCmds] = moveClipboardFocus(openClipboardModel, 1);
    expect(mInitDown.panel.kind === "clipboard" && mInitDown.panel.focusedId).toEqual(just(c3));
    expect(downCmds).toEqual([
      { kind: "BlurClipboardSearch" },
      { kind: "ScrollFocusedClipIntoView", delayMs: 0 },
    ]);
    const [mInitUp] = moveClipboardFocus(openClipboardModel, -1);
    expect(mInitUp.panel.kind === "clipboard" && mInitUp.panel.focusedId).toEqual(just(c3));

    // ↑ moves upward: c3 -> c2 -> c1, clamped at top (c1)
    const [mUp1] = moveClipboardFocus(mInitUp, -1);
    expect(mUp1.panel.kind === "clipboard" && mUp1.panel.focusedId).toEqual(just(c2));
    const [mUp2] = moveClipboardFocus(mUp1, -1);
    expect(mUp2.panel.kind === "clipboard" && mUp2.panel.focusedId).toEqual(just(c1));
    const [mClampTop] = moveClipboardFocus(mUp2, -1);
    expect(mClampTop.panel.kind === "clipboard" && mClampTop.panel.focusedId).toEqual(just(c1));
    // ↓ moves downward: c1 -> c2 -> c3, clamped at bottom (c3)
    const [mClampBottom] = moveClipboardFocus(mInitUp, 1);
    expect(mClampBottom.panel.kind === "clipboard" && mClampBottom.panel.focusedId).toEqual(
      just(c3),
    );

    // Activate copy / preview / select on focused item (c2)
    const [, copyCmds] = activateFocusedClip(mUp1, "copy");
    expect(copyCmds).toEqual([{ kind: "CopyClipItem", id: c2, text: "次のテキスト" }]);
    const [mPrev] = activateFocusedClip(mUp1, "preview");
    expect(mPrev.panel.kind === "clipboard" && mPrev.panel.previewId).toEqual(just(c2));
    const [mSel, selCmds] = activateFocusedClip(mUp1, "select");
    expect(mSel.panel.kind === "clipboard" && mSel.panel.selectedIds).toEqual([c2]);
    expect(selCmds).toEqual([{ kind: "ScrollFocusedClipIntoView", delayMs: 200 }]);
    const [mUnsel, unselCmds] = activateFocusedClip(mSel, "select");
    expect(mUnsel.panel.kind === "clipboard" && mUnsel.panel.selectedIds).toEqual([]);
    expect(unselCmds).toEqual([]);

    // Search filtering out focused item clears focusedId; confirmClipboardSearch focuses latest match
    const [mFiltered] = setClipboardSearch(mUp1, "最初");
    expect(mFiltered.panel.kind === "clipboard" && mFiltered.panel.focusedId).toEqual(nothing());
    const [mConfirmed, confirmCmds] = confirmClipboardSearch(mFiltered);
    expect(mConfirmed.panel.kind === "clipboard" && mConfirmed.panel.focusedId).toEqual(just(c1));
    expect(confirmCmds).toEqual([
      { kind: "BlurClipboardSearch" },
      { kind: "ScrollFocusedClipIntoView", delayMs: 0 },
    ]);

    // Focus item directly via row click blurs search and sets focusedId
    const [mFocusedByClick, clickFocusCmds] = focusClipboardItem(openClipboardModel, c2);
    expect(mFocusedByClick.panel.kind === "clipboard" && mFocusedByClick.panel.focusedId).toEqual(
      just(c2),
    );
    expect(clickFocusCmds).toEqual([{ kind: "BlurClipboardSearch" }]);

    // Deleting focused item clears focusedId
    const [mDeleted] = commitDeleteClip(mUp2, c1);
    expect(mDeleted.panel.kind === "clipboard" && mDeleted.panel.focusedId).toEqual(nothing());

    // Empty list blurs search and clears focus; closed panel is no-op
    const emptyOpen: ContentModel = { ...INITIAL_CONTENT_MODEL, panel: INITIAL_CLIPBOARD_PANEL };
    expect(moveClipboardFocus(emptyOpen, 1)).toEqual([
      emptyOpen,
      [{ kind: "BlurClipboardSearch" }],
    ]);
    expect(confirmClipboardSearch(emptyOpen)).toEqual([
      emptyOpen,
      [{ kind: "BlurClipboardSearch" }],
    ]);
    expect(activateFocusedClip(emptyOpen, "copy")).toEqual([emptyOpen, []]);
    expect(focusClipboardItem(INITIAL_CONTENT_MODEL, c1)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(moveClipboardFocus(INITIAL_CONTENT_MODEL, 1)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(confirmClipboardSearch(INITIAL_CONTENT_MODEL)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(activateFocusedClip(INITIAL_CONTENT_MODEL, "copy")).toEqual([INITIAL_CONTENT_MODEL, []]);
  });

  it("returns unchanged model with no commands when clipboard panel is closed", () => {
    const closed = INITIAL_CONTENT_MODEL;
    expect(setClipboardSearch(closed, "q")).toEqual([closed, []]);
    expect(clearClipboardSearch(closed)).toEqual([closed, []]);
    expect(focusClipboardSearch(closed)).toEqual([closed, []]);
    expect(blurClipboardSearch(closed)).toEqual([closed, []]);
    expect(toggleClipboardSelect(closed, c1)).toEqual([closed, []]);
    expect(clearClipboardSelection(closed)).toEqual([closed, []]);
    expect(toggleClipboardPreview(closed, c1)).toEqual([closed, []]);
    expect(closeClipboardPreview(closed)).toEqual([closed, []]);
    expect(markClipboardCopiedOne(closed, c1)).toEqual([closed, []]);
    expect(clearClipboardCopiedOne(closed, c1)).toEqual([closed, []]);
    expect(batchCopyClipboard(closed)).toEqual([closed, []]);
    expect(markClipboardBatchCopied(closed, 5)).toEqual([closed, []]);
    expect(clearClipboardBatchCopied(closed)).toEqual([closed, []]);
    expect(startDeleteClip(closed, c1)).toEqual([closed, []]);
    expect(zoomClipboardThumbnail(closed, "x")).toEqual([closed, []]);
    expect(closeClipboardZoom(closed)).toEqual([closed, []]);
  });
});
