import { COPY_SEPS, getVisibleClips, type ClipItem } from "../../../entities/clip";
import {
  toMaybe,
  just,
  Maybe,
  maybe,
  noCmd,
  nothing,
  withCmds,
  type ClipId,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ContentMsg } from "./msg";
import type { ClipboardPanelState, ContentModel } from "./state";

type ContentTransition = Transition<ContentModel, ContentCmd>;

// ClipboardFooter の grid-template-rows 展開時間 (MOTION_DURATION.base = 180ms) + 1 frame 余裕
const BATCH_DRAWER_SCROLL_DELAY_MS = 200;

function withClipboardPanel(
  model: ContentModel,
  fn: (panel: ClipboardPanelState) => ContentTransition,
): ContentTransition {
  return model.panel.kind === "clipboard" ? fn(model.panel) : noCmd(model);
}

function updateClipboardPanel(
  model: ContentModel,
  panel: ClipboardPanelState,
  patch: Partial<ClipboardPanelState>,
): ContentTransition {
  return noCmd({ ...model, panel: { ...panel, ...patch } });
}

function toggleIdInList(ids: readonly ClipId[], id: ClipId): readonly ClipId[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

function toggleMaybeId(current: Maybe<ClipId>, id: ClipId): Maybe<ClipId> {
  return Maybe.elem(current, id) ? nothing() : just(id);
}

export function reconcileCursorId(
  clips: readonly ClipItem[],
  query: string,
  cursorId: Maybe<ClipId>,
): Maybe<ClipId> {
  return maybe(cursorId, nothing(), (id) =>
    getVisibleClips(clips, query).some((item) => item.id === id) ? cursorId : nothing(),
  );
}

export function setClipboardSearch(model: ContentModel, query: string): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, {
      searchQuery: query,
      cursorId: reconcileCursorId(model.clips, query, panel.cursorId),
    }),
  );
}

export function clearClipboardSearch(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const cursorId = reconcileCursorId(model.clips, "", panel.cursorId);
    return panel.searchQuery.length === 0 && cursorId.kind === panel.cursorId.kind
      ? noCmd(model)
      : updateClipboardPanel(model, panel, { searchQuery: "", cursorId });
  });
}

function computeNextCursorIndex(currentIndex: number, length: number, delta: -1 | 1): number {
  if (currentIndex === -1) {
    return length - 1;
  }
  return Math.max(0, Math.min(length - 1, currentIndex + delta));
}

function setClipCursorAndScroll(
  model: ContentModel,
  panel: ClipboardPanelState,
  cursorId: Maybe<ClipId>,
): ContentTransition {
  const cmds: readonly ContentCmd[] =
    cursorId.kind === "just"
      ? [{ kind: "BlurClipboardSearch" }, { kind: "ScrollToClipAtCursorAfter", delayMs: 0 }]
      : [{ kind: "BlurClipboardSearch" }];
  return withCmds({ ...model, panel: { ...panel, cursorId } }, cmds);
}

export function setClipCursor(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    withCmds({ ...model, panel: { ...panel, cursorId: just(id) } }, [
      { kind: "BlurClipboardSearch" },
    ]),
  );
}

export function moveClipCursor(model: ContentModel, delta: -1 | 1): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    if (visible.length === 0) {
      return setClipCursorAndScroll(model, panel, nothing());
    }
    const currentIndex = maybe(panel.cursorId, -1, (id) =>
      visible.findIndex((item) => item.id === id),
    );
    const nextItem = visible[computeNextCursorIndex(currentIndex, visible.length, delta)];
    return setClipCursorAndScroll(model, panel, nextItem ? just(nextItem.id) : nothing());
  });
}

export function confirmClipboardSearch(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    const latest = visible[visible.length - 1];
    if (!latest) {
      return setClipCursorAndScroll(model, panel, nothing());
    }
    const stillVisible = maybe(panel.cursorId, false, (id) =>
      visible.some((item) => item.id === id),
    );
    const nextCursor = stillVisible ? panel.cursorId : just(latest.id);
    return setClipCursorAndScroll(model, panel, nextCursor);
  });
}

function toggleSelectionWithScroll(
  model: ContentModel,
  panel: ClipboardPanelState,
  id: ClipId,
): ContentTransition {
  const selectedIds = toggleIdInList(panel.selectedIds, id);
  const nextModel = { ...model, panel: { ...panel, selectedIds, cursorId: just(id) } };
  return panel.selectedIds.length === 0 && selectedIds.length > 0
    ? withCmds(nextModel, [
        { kind: "ScrollToClipAtCursorAfter", delayMs: BATCH_DRAWER_SCROLL_DELAY_MS },
      ])
    : noCmd(nextModel);
}

export function activateClipAtCursor(
  model: ContentModel,
  mode: "copy" | "preview" | "select",
): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    const target = maybe(panel.cursorId, nothing(), (id) =>
      toMaybe(visible.find((item) => item.id === id)),
    );
    return maybe(target, noCmd(model), (item) => {
      if (mode === "copy") {
        return withCmds(model, [{ kind: "CopyClip", id: item.id, text: item.text }]);
      }
      if (mode === "preview") {
        return updateClipboardPanel(model, panel, {
          previewId: toggleMaybeId(panel.previewId, item.id),
        });
      }
      return toggleSelectionWithScroll(model, panel, item.id);
    });
  });
}

export function focusClipboardSearch(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, () => withCmds(model, [{ kind: "FocusClipboardSearch" }]));
}

export function blurClipboardSearch(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, () => withCmds(model, [{ kind: "BlurClipboardSearch" }]));
}

export function toggleClipboardSelect(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) => toggleSelectionWithScroll(model, panel, id));
}

export function clearClipboardSelection(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, { selectedIds: [] }),
  );
}

export function toggleClipboardPreview(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, {
      previewId: toggleMaybeId(panel.previewId, id),
      cursorId: just(id),
    }),
  );
}

export function closeClipboardPreview(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, { previewId: nothing() }),
  );
}

export function startCopyClip(model: ContentModel, item: ClipItem): ContentTransition {
  const nextModel =
    model.panel.kind === "clipboard"
      ? { ...model, panel: { ...model.panel, cursorId: just(item.id) } }
      : model;
  return withCmds(nextModel, [{ kind: "CopyClip", id: item.id, text: item.text }]);
}

const COPIED_MARK_MS = 1100;
const BATCH_COPIED_MARK_MS = 1400;

function thenAfter(
  [model, cmds]: ContentTransition,
  delayMs: number,
  scope: string,
  msg: ContentMsg,
): ContentTransition {
  return withCmds(model, [...cmds, { kind: "DispatchAfter", delayMs, scope, msg }]);
}

export function markClipCopied(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    thenAfter(
      updateClipboardPanel(model, panel, { copiedId: just(id) }),
      COPIED_MARK_MS,
      `copied:${id}`,
      { kind: "ClipCopiedMarkExpired", id },
    ),
  );
}

export function expireClipCopiedMark(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    Maybe.elem(panel.copiedId, id)
      ? updateClipboardPanel(model, panel, { copiedId: nothing() })
      : noCmd(model),
  );
}

export function startCopySelectedClips(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const byId = new Map(model.clips.map((it) => [it.id, it.text]));
    const sep = COPY_SEPS.find((s) => s.id === model.copySepId) ?? COPY_SEPS[0];
    const combined = panel.selectedIds
      .map((id) => byId.get(id))
      .filter((t) => typeof t === "string")
      .join(sep?.value ?? "\n\n");
    return combined
      ? withCmds(model, [{ kind: "CopySelectedClips", text: combined }])
      : noCmd(model);
  });
}

export function markSelectedClipsCopied(model: ContentModel, charCount: number): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    thenAfter(
      updateClipboardPanel(model, panel, { batchCopiedChars: just(charCount) }),
      BATCH_COPIED_MARK_MS,
      "copied:batch",
      { kind: "SelectedClipsCopiedMarkExpired" },
    ),
  );
}

export function expireSelectedClipsCopiedMark(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, { batchCopiedChars: nothing() }),
  );
}

export function startDeleteClip(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const removingIds = panel.removingIds.includes(id)
      ? panel.removingIds
      : [...panel.removingIds, id];
    return withCmds({ ...model, panel: { ...panel, removingIds } }, [
      {
        kind: "DispatchAfter",
        delayMs: 140,
        scope: `clip:${id}`,
        msg: { kind: "ClipRemovalAnimationFinished", id },
      },
    ]);
  });
}

export function finishClipRemoval(model: ContentModel, id: ClipId): ContentTransition {
  const nextItems = model.clips.filter((item) => item.id !== id);
  const nextPanel =
    model.panel.kind === "clipboard"
      ? {
          ...model.panel,
          cursorId: reconcileCursorId(nextItems, model.panel.searchQuery, model.panel.cursorId),
          removingIds: model.panel.removingIds.filter((x) => x !== id),
          selectedIds: model.panel.selectedIds.filter((x) => x !== id),
          previewId: Maybe.elem(model.panel.previewId, id)
            ? nothing<ClipId>()
            : model.panel.previewId,
        }
      : model.panel;
  return withCmds(
    {
      ...model,
      clips: nextItems,
      panel: nextPanel,
    },
    [{ kind: "clips:delete", id }],
  );
}

export function zoomClipboardThumbnail(model: ContentModel, src: string): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, { zoomedThumbnail: just(src) }),
  );
}

export function closeClipboardZoom(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, { zoomedThumbnail: nothing() }),
  );
}
