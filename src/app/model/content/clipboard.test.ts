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
  copyClipboardOne,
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

const items: readonly ClipItem[] = [
  { id: c1, text: "最初のテキスト", thumb: "", createdAt: 100 },
  { id: c2, text: "次のテキスト", thumb: "", createdAt: 200 },
  { id: c3, text: "", thumb: "", createdAt: 300 },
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

    const [, copyCmds] = copyClipboardOne(openClipboardModel, items[0] as ClipItem);
    expect(copyCmds).toEqual([{ kind: "CopyClipItem", id: c1, text: "最初のテキスト" }]);

    const [mCopied] = markClipboardCopiedOne(openClipboardModel, c1);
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

    const [mBatch] = markClipboardBatchCopied(openClipboardModel, 42);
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
    expect(delCmds).toEqual([{ kind: "ScheduleDeleteClip", id: c1, delayMs: 140 }]);
    const [m2Dup] = startDeleteClip(m2, c1);
    expect(m2Dup.panel.kind === "clipboard" && m2Dup.panel.removingIds).toEqual([c1]);

    const [m3, commitCmds] = commitDeleteClip(m2, c1);
    expect(m3.clips.map((c) => c.id)).toEqual([c2, c3]);
    expect(m3.panel.kind === "clipboard" && m3.panel.removingIds).toEqual([]);
    expect(m3.panel.kind === "clipboard" && m3.panel.selectedIds).toEqual([]);
    expect(m3.panel.kind === "clipboard" && m3.panel.previewId).toEqual(nothing());
    expect(commitCmds).toEqual([
      { kind: "SendRuntimeMessage", message: { type: "clips:delete", id: c1 } },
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
      { kind: "SendRuntimeMessage", message: { type: "clips:delete", id: c1 } },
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

  it("moves focus with ↑/↓ clamped to visible items, activates copy/preview, and reconciles on search/delete", () => {
    const [mDown1] = moveClipboardFocus(openClipboardModel, 1);
    expect(mDown1.panel.kind === "clipboard" && mDown1.panel.focusedId).toEqual(just(c1));
    const [mDown2] = moveClipboardFocus(mDown1, 1);
    expect(mDown2.panel.kind === "clipboard" && mDown2.panel.focusedId).toEqual(just(c2));
    // ArrowUp from nothing() starts at last item
    const [mUpFromNone] = moveClipboardFocus(openClipboardModel, -1);
    expect(mUpFromNone.panel.kind === "clipboard" && mUpFromNone.panel.focusedId).toEqual(just(c3));
    // Clamped at top boundary
    const [mClampTop] = moveClipboardFocus(mDown1, -1);
    expect(mClampTop.panel.kind === "clipboard" && mClampTop.panel.focusedId).toEqual(just(c1));

    // Activate copy / preview / select on focused item
    const [, copyCmds] = activateFocusedClip(mDown2, "copy");
    expect(copyCmds).toEqual([{ kind: "CopyClipItem", id: c2, text: "次のテキスト" }]);
    const [mPrev] = activateFocusedClip(mDown2, "preview");
    expect(mPrev.panel.kind === "clipboard" && mPrev.panel.previewId).toEqual(just(c2));
    const [mSel] = activateFocusedClip(mDown2, "select");
    expect(mSel.panel.kind === "clipboard" && mSel.panel.selectedIds).toEqual([c2]);
    const [mUnsel] = activateFocusedClip(mSel, "select");
    expect(mUnsel.panel.kind === "clipboard" && mUnsel.panel.selectedIds).toEqual([]);

    // Search filtering out focused item clears focusedId
    const [mFiltered] = setClipboardSearch(mDown2, "最初");
    expect(mFiltered.panel.kind === "clipboard" && mFiltered.panel.focusedId).toEqual(nothing());
    const [mFilteredFocus] = moveClipboardFocus(mFiltered, 1);
    expect(mFilteredFocus.panel.kind === "clipboard" && mFilteredFocus.panel.focusedId).toEqual(
      just(c1),
    );

    // Deleting focused item clears focusedId
    const [mDeleted] = commitDeleteClip(mDown1, c1);
    expect(mDeleted.panel.kind === "clipboard" && mDeleted.panel.focusedId).toEqual(nothing());

    // Empty list clears focus; closed panel is no-op
    const emptyOpen: ContentModel = { ...INITIAL_CONTENT_MODEL, panel: INITIAL_CLIPBOARD_PANEL };
    expect(moveClipboardFocus(emptyOpen, 1)[0].panel).toEqual(INITIAL_CLIPBOARD_PANEL);
    expect(activateFocusedClip(emptyOpen, "copy")).toEqual([emptyOpen, []]);
    expect(moveClipboardFocus(INITIAL_CONTENT_MODEL, 1)).toEqual([INITIAL_CONTENT_MODEL, []]);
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
