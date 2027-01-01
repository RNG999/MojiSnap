import { DIR_MODES } from "../../../entities/ocr";
import { just, matchKind, maybe, nothing, type Maybe } from "../../../shared/model";
import type { ContentMsg } from "./msg";
import type { ClipboardPanelState, ContentModel, OverlayPanelState } from "./state";

function overlayKeyToMsg(
  key: string,
  hasModifier: boolean,
  panel: OverlayPanelState,
  dir: ContentModel["dir"],
): Maybe<ContentMsg> {
  if (key === "Escape") {
    return just(
      panel.panelOpen
        ? { kind: "Overlay", msg: { kind: "TogglePanel" } }
        : { kind: "Overlay", msg: { kind: "Close" } },
    );
  }
  if (panel.drag.kind === "dragging" || hasModifier) {
    return nothing();
  }
  const lower = key.toLowerCase();
  if (lower === "v") {
    const index = DIR_MODES.findIndex((m) => m.id === dir);
    const nextDir = DIR_MODES[(index + 1) % DIR_MODES.length]?.id ?? "auto";
    return just({ kind: "Overlay", msg: { kind: "ChangeDir", dir: nextDir } });
  }
  if (lower === "c") {
    return just({ kind: "Overlay", msg: { kind: "OpenClipboard" } });
  }
  return nothing();
}

function clipboardEscapeToMsg(searchQuery: string, isEditing: boolean): Maybe<ContentMsg> {
  if (searchQuery.length > 0) {
    return just({ kind: "Clipboard", msg: { kind: "ClearSearch" } });
  }
  return just(
    isEditing
      ? { kind: "Key", msg: { kind: "BlurClipboardSearch" } }
      : { kind: "Clipboard", msg: { kind: "Close" } },
  );
}

function clipboardNavKeyToMsg(
  key: string,
  panel: ClipboardPanelState,
  isEditing: boolean,
): Maybe<ContentMsg> {
  if (key === "ArrowDown") {
    return just({ kind: "Key", msg: { kind: "MoveClipFocus", delta: 1 } });
  }
  if (key === "ArrowUp") {
    return just({ kind: "Key", msg: { kind: "MoveClipFocus", delta: -1 } });
  }
  if (key === "Enter") {
    if (isEditing) {
      return just({ kind: "Key", msg: { kind: "ConfirmClipboardSearch" } });
    }
    if (panel.selectedIds.length > 0) {
      return just({ kind: "Clipboard", msg: { kind: "CopySelectedClips" } });
    }
    return panel.focusedId.kind === "just"
      ? just({ kind: "Key", msg: { kind: "ActivateFocusedClip", mode: "copy" } })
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
): Maybe<ContentMsg> {
  if (key === "Escape") {
    const closeOrClearSearch = clipboardEscapeToMsg(panel.searchQuery, isEditing);
    return maybe<string, Maybe<ContentMsg>>(
      maybe<string, Maybe<ContentMsg>>(
        closeOrClearSearch,
        () => just({ kind: "Clipboard", msg: { kind: "ClosePreview" } }),
        panel.previewId,
      ),
      () => just({ kind: "Clipboard", msg: { kind: "CloseZoom" } }),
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
    return just({ kind: "Key", msg: { kind: "ActivateFocusedClip", mode: "select" } });
  }
  const lower = key.toLowerCase();
  if (lower === "p" && panel.focusedId.kind === "just") {
    return just({ kind: "Key", msg: { kind: "ActivateFocusedClip", mode: "preview" } });
  }
  if (lower === "s") {
    return just({ kind: "Clipboard", msg: { kind: "StartOcr" } });
  }
  if (key === "/" && hasSearchInput) {
    return just({ kind: "Key", msg: { kind: "FocusClipboardSearch" } });
  }
  return nothing();
}

export function keydownToMsg(
  model: ContentModel,
  key: string,
  hasModifier: boolean,
  isEditing = false,
): Maybe<ContentMsg> {
  const asked = matchKind<ContentModel["panel"], Maybe<ContentMsg>>(model.panel, {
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
        ? just({ kind: "Key", msg: { kind: "CancelLatestActiveJob" } })
        : nothing(),
  });
  return asked;
}
