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
import type { ClipPanelState, ClipPreview, ContentModel } from "./state";

type ContentTransition = Transition<ContentModel, ContentCmd>;

// ClipPanelFooter の grid-template-rows 展開時間 (MOTION_DURATION.base = 180ms) + 1 frame 余裕
const BATCH_DRAWER_SCROLL_DELAY_MS = 200;

function withClipPanel(
  model: ContentModel,
  fn: (panel: ClipPanelState) => ContentTransition,
): ContentTransition {
  return model.panel.kind === "clips" ? fn(model.panel) : noCmd(model);
}

function updateClipPanel(
  model: ContentModel,
  panel: ClipPanelState,
  patch: Partial<ClipPanelState>,
): ContentTransition {
  return noCmd({ ...model, panel: { ...panel, ...patch } });
}

function toggleIdInList(ids: readonly ClipId[], id: ClipId): readonly ClipId[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

function togglePreview(current: Maybe<ClipPreview>, id: ClipId): Maybe<ClipPreview> {
  return maybe(current, false, (preview) => preview.id === id)
    ? nothing()
    : just({ id, draft: nothing() });
}

/** A preview, and the draft in it, is kept only while its clip exists. */
export function reconcilePreview(
  clips: readonly ClipItem[],
  preview: Maybe<ClipPreview>,
): Maybe<ClipPreview> {
  return maybe(preview, nothing(), ({ id }) =>
    clips.some((item) => item.id === id) ? preview : nothing(),
  );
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

export function setClipSearch(model: ContentModel, query: string): ContentTransition {
  return withClipPanel(model, (panel) =>
    updateClipPanel(model, panel, {
      searchQuery: query,
      cursorId: reconcileCursorId(model.clips, query, panel.cursorId),
    }),
  );
}

export function clearClipSearch(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => {
    const cursorId = reconcileCursorId(model.clips, "", panel.cursorId);
    return panel.searchQuery.length === 0 && cursorId.kind === panel.cursorId.kind
      ? noCmd(model)
      : updateClipPanel(model, panel, { searchQuery: "", cursorId });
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
  panel: ClipPanelState,
  cursorId: Maybe<ClipId>,
): ContentTransition {
  const cmds: readonly ContentCmd[] =
    cursorId.kind === "just"
      ? [{ kind: "BlurClipSearch" }, { kind: "ScrollToClipAtCursorAfter", delayMs: 0 }]
      : [{ kind: "BlurClipSearch" }];
  return withCmds({ ...model, panel: { ...panel, cursorId } }, cmds);
}

export function setClipCursor(model: ContentModel, id: ClipId): ContentTransition {
  return withClipPanel(model, (panel) =>
    withCmds({ ...model, panel: { ...panel, cursorId: just(id) } }, [{ kind: "BlurClipSearch" }]),
  );
}

export function moveClipCursor(model: ContentModel, delta: -1 | 1): ContentTransition {
  return withClipPanel(model, (panel) => {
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

export function confirmClipSearch(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => {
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
  panel: ClipPanelState,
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
  return withClipPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    const target = maybe(panel.cursorId, nothing(), (id) =>
      toMaybe(visible.find((item) => item.id === id)),
    );
    return maybe(target, noCmd(model), (item) => {
      if (mode === "copy") {
        return withCmds(model, [{ kind: "CopyClip", id: item.id, text: item.text }]);
      }
      if (mode === "preview") {
        return updateClipPanel(model, panel, {
          preview: togglePreview(panel.preview, item.id),
        });
      }
      return toggleSelectionWithScroll(model, panel, item.id);
    });
  });
}

export function focusClipSearch(model: ContentModel): ContentTransition {
  return withClipPanel(model, () => withCmds(model, [{ kind: "FocusClipSearch" }]));
}

export function blurClipSearch(model: ContentModel): ContentTransition {
  return withClipPanel(model, () => withCmds(model, [{ kind: "BlurClipSearch" }]));
}

export function toggleClipSelect(model: ContentModel, id: ClipId): ContentTransition {
  return withClipPanel(model, (panel) => toggleSelectionWithScroll(model, panel, id));
}

export function clearClipSelection(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => updateClipPanel(model, panel, { selectedIds: [] }));
}

export function toggleClipPreview(model: ContentModel, id: ClipId): ContentTransition {
  return withClipPanel(model, (panel) =>
    updateClipPanel(model, panel, {
      preview: togglePreview(panel.preview, id),
      cursorId: just(id),
    }),
  );
}

export function closeClipPreview(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => updateClipPanel(model, panel, { preview: nothing() }));
}

export function startCopyClip(model: ContentModel, item: ClipItem): ContentTransition {
  const nextModel =
    model.panel.kind === "clips"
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
  return withClipPanel(model, (panel) =>
    thenAfter(
      updateClipPanel(model, panel, { copiedId: just(id) }),
      COPIED_MARK_MS,
      `copied:${id}`,
      { kind: "ClipCopiedMarkExpired", id },
    ),
  );
}

export function expireClipCopiedMark(model: ContentModel, id: ClipId): ContentTransition {
  return withClipPanel(model, (panel) =>
    Maybe.elem(panel.copiedId, id)
      ? updateClipPanel(model, panel, { copiedId: nothing() })
      : noCmd(model),
  );
}

export function startCopySelectedClips(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => {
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
  return withClipPanel(model, (panel) =>
    thenAfter(
      updateClipPanel(model, panel, { batchCopiedChars: just(charCount) }),
      BATCH_COPIED_MARK_MS,
      "copied:batch",
      { kind: "SelectedClipsCopiedMarkExpired" },
    ),
  );
}

export function expireSelectedClipsCopiedMark(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) =>
    updateClipPanel(model, panel, { batchCopiedChars: nothing() }),
  );
}

export function startDeleteClip(model: ContentModel, id: ClipId): ContentTransition {
  return withClipPanel(model, (panel) => {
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
    model.panel.kind === "clips"
      ? {
          ...model.panel,
          cursorId: reconcileCursorId(nextItems, model.panel.searchQuery, model.panel.cursorId),
          removingIds: model.panel.removingIds.filter((x) => x !== id),
          selectedIds: model.panel.selectedIds.filter((x) => x !== id),
          preview: reconcilePreview(nextItems, model.panel.preview),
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

export function zoomClipThumbnail(model: ContentModel, src: string): ContentTransition {
  return withClipPanel(model, (panel) =>
    updateClipPanel(model, panel, { zoomedThumbnail: just(src) }),
  );
}

export function closeClipZoom(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) =>
    updateClipPanel(model, panel, { zoomedThumbnail: nothing() }),
  );
}
