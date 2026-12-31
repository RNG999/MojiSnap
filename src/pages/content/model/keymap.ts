import { DIR_MODES } from "../../../entities/ocr";
import { just, matchKind, maybe, nothing, type Maybe } from "../../../shared/model";
import type { ContentMsg, KeyMsg } from "./msg";
import type { ClipboardPanelState, ContentModel, OverlayPanelState } from "./state";

function overlayKeyToMsg(
  key: string,
  hasModifier: boolean,
  panel: OverlayPanelState,
  dir: ContentModel["dir"],
): Maybe<KeyMsg> {
  if (key === "Escape") {
    return just(panel.panelOpen ? { kind: "OverlayTogglePanel" } : { kind: "CloseOverlay" });
  }
  if (panel.drag.kind === "dragging" || hasModifier) {
    return nothing();
  }
  const lower = key.toLowerCase();
  if (lower === "v") {
    const idx = DIR_MODES.findIndex((m) => m.id === dir);
    const nextDir = DIR_MODES[(idx + 1) % DIR_MODES.length]?.id ?? "auto";
    return just({ kind: "ChangeDir", dir: nextDir });
  }
  if (lower === "c") {
    return just({ kind: "OpenClipboard" });
  }
  return nothing();
}

function clipboardEscapeToMsg(searchQuery: string, isEditing: boolean): Maybe<KeyMsg> {
  if (searchQuery.length > 0) {
    return just({ kind: "ClipboardClearSearch" });
  }
  return just(isEditing ? { kind: "ClipboardBlurSearch" } : { kind: "CloseClipboard" });
}

function clipboardNavKeyToMsg(
  key: string,
  panel: ClipboardPanelState,
  isEditing: boolean,
): Maybe<KeyMsg> {
  if (key === "ArrowDown") {
    return just({ kind: "ClipboardMoveFocus", delta: 1 });
  }
  if (key === "ArrowUp") {
    return just({ kind: "ClipboardMoveFocus", delta: -1 });
  }
  if (key === "Enter") {
    if (isEditing) {
      return just({ kind: "ClipboardConfirmSearch" });
    }
    if (panel.selectedIds.length > 0) {
      return just({ kind: "ClipboardBatchCopy" });
    }
    return panel.focusedId.kind === "just"
      ? just({ kind: "ClipboardActivateFocused", mode: "copy" })
      : nothing();
  }
  return nothing();
}

function clipboardKeyToMsg(
  key: string,
  hasModifier: boolean,
  panel: ClipboardPanelState,
  isEditing: boolean,
  hasSearchInput: boolean,
): Maybe<KeyMsg> {
  if (key === "Escape") {
    const closeOrClearSearch = clipboardEscapeToMsg(panel.searchQuery, isEditing);
    return maybe<string, Maybe<KeyMsg>>(
      maybe<string, Maybe<KeyMsg>>(
        closeOrClearSearch,
        () => just({ kind: "ClipboardClosePreview" }),
        panel.previewId,
      ),
      () => just({ kind: "ClipboardCloseZoom" }),
      panel.zoomedThumbnail,
    );
  }
  if (panel.zoomedThumbnail.kind !== "nothing" || hasModifier) {
    return nothing();
  }
  const nav = clipboardNavKeyToMsg(key, panel, isEditing);
  if (nav.kind === "just" || isEditing) {
    return nav;
  }
  if (key === " " && panel.focusedId.kind === "just") {
    return just({ kind: "ClipboardActivateFocused", mode: "select" });
  }
  const lower = key.toLowerCase();
  if (lower === "p" && panel.focusedId.kind === "just") {
    return just({ kind: "ClipboardActivateFocused", mode: "preview" });
  }
  if (lower === "s") {
    return just({ kind: "OpenOverlay" });
  }
  if (key === "/" && hasSearchInput) {
    return just({ kind: "ClipboardFocusSearch" });
  }
  return nothing();
}

export function keydownToMsg(
  model: ContentModel,
  key: string,
  hasModifier: boolean,
  isEditing = false,
): Maybe<ContentMsg> {
  const asked = matchKind<ContentModel["panel"], Maybe<KeyMsg>>(model.panel, {
    overlay: (panel) => overlayKeyToMsg(key, hasModifier, panel, model.dir),
    clipboard: (panel) =>
      clipboardKeyToMsg(
        key,
        hasModifier,
        panel,
        isEditing,
        model.clips.length > 0 || panel.searchQuery.length > 0,
      ),
    closed: () =>
      key === "Escape" && Object.values(model.activeJobs).some((j) => !j.cancelled)
        ? just({ kind: "CancelLatestActiveJob" })
        : nothing(),
  });
  return maybe<KeyMsg, Maybe<ContentMsg>>(nothing(), (msg) => just({ kind: "Key", msg }), asked);
}
