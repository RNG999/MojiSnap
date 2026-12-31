import { COPY_SEPS, getVisibleClips, type ClipItem } from "../../../entities/clip";
import {
  fromUndefined,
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
  return Maybe.contains(current, id) ? nothing() : just(id);
}

export function reconcileFocusedId(
  clips: readonly ClipItem[],
  query: string,
  focusedId: Maybe<ClipId>,
): Maybe<ClipId> {
  return maybe<ClipId, Maybe<ClipId>>(
    nothing(),
    (id) => (getVisibleClips(clips, query).some((item) => item.id === id) ? focusedId : nothing()),
    focusedId,
  );
}

export function setClipboardSearch(model: ContentModel, query: string): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, {
      searchQuery: query,
      focusedId: reconcileFocusedId(model.clips, query, panel.focusedId),
    }),
  );
}

export function clearClipboardSearch(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const focusedId = reconcileFocusedId(model.clips, "", panel.focusedId);
    return panel.searchQuery.length === 0 && focusedId.kind === panel.focusedId.kind
      ? noCmd(model)
      : updateClipboardPanel(model, panel, { searchQuery: "", focusedId });
  });
}

function computeNextFocusIndex(currentIdx: number, length: number, delta: -1 | 1): number {
  if (currentIdx === -1) {
    return length - 1;
  }
  return Math.max(0, Math.min(length - 1, currentIdx + delta));
}

function focusClipAndScroll(
  model: ContentModel,
  panel: ClipboardPanelState,
  focusedId: Maybe<ClipId>,
): ContentTransition {
  const cmds: readonly ContentCmd[] =
    focusedId.kind === "just"
      ? [{ kind: "BlurClipboardSearch" }, { kind: "ScrollFocusedClipIntoView", delayMs: 0 }]
      : [{ kind: "BlurClipboardSearch" }];
  return withCmds({ ...model, panel: { ...panel, focusedId } }, cmds);
}

export function focusClipboardItem(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    withCmds({ ...model, panel: { ...panel, focusedId: just(id) } }, [
      { kind: "BlurClipboardSearch" },
    ]),
  );
}

export function moveClipboardFocus(model: ContentModel, delta: -1 | 1): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    if (visible.length === 0) {
      return focusClipAndScroll(model, panel, nothing());
    }
    const currentIdx = maybe(
      -1,
      (id) => visible.findIndex((item) => item.id === id),
      panel.focusedId,
    );
    const nextItem = visible[computeNextFocusIndex(currentIdx, visible.length, delta)];
    return focusClipAndScroll(model, panel, nextItem ? just(nextItem.id) : nothing());
  });
}

export function confirmClipboardSearch(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    const latest = visible[visible.length - 1];
    if (!latest) {
      return focusClipAndScroll(model, panel, nothing());
    }
    const stillVisible = maybe(
      false,
      (id) => visible.some((item) => item.id === id),
      panel.focusedId,
    );
    const nextFocused = stillVisible ? panel.focusedId : just(latest.id);
    return focusClipAndScroll(model, panel, nextFocused);
  });
}

function toggleSelectionWithScroll(
  model: ContentModel,
  panel: ClipboardPanelState,
  id: ClipId,
): ContentTransition {
  const selectedIds = toggleIdInList(panel.selectedIds, id);
  const nextModel = { ...model, panel: { ...panel, selectedIds, focusedId: just(id) } };
  return panel.selectedIds.length === 0 && selectedIds.length > 0
    ? withCmds(nextModel, [
        { kind: "ScrollFocusedClipIntoView", delayMs: BATCH_DRAWER_SCROLL_DELAY_MS },
      ])
    : noCmd(nextModel);
}

export function activateFocusedClip(
  model: ContentModel,
  mode: "copy" | "preview" | "select",
): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const visible = getVisibleClips(model.clips, panel.searchQuery);
    const target = maybe<ClipId, Maybe<ClipItem>>(
      nothing(),
      (id) => fromUndefined(visible.find((item) => item.id === id)),
      panel.focusedId,
    );
    return maybe<ClipItem, Transition<ContentModel, ContentCmd>>(
      noCmd(model),
      (item) => {
        if (mode === "copy") {
          return withCmds(model, [{ kind: "CopyClipItem", id: item.id, text: item.text }]);
        }
        if (mode === "preview") {
          return updateClipboardPanel(model, panel, {
            previewId: toggleMaybeId(panel.previewId, item.id),
          });
        }
        return toggleSelectionWithScroll(model, panel, item.id);
      },
      target,
    );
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
      focusedId: just(id),
    }),
  );
}

export function closeClipboardPreview(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    updateClipboardPanel(model, panel, { previewId: nothing() }),
  );
}

export function copyClipboardOne(model: ContentModel, item: ClipItem): ContentTransition {
  const nextModel =
    model.panel.kind === "clipboard"
      ? { ...model, panel: { ...model.panel, focusedId: just(item.id) } }
      : model;
  return withCmds(nextModel, [{ kind: "CopyClipItem", id: item.id, text: item.text }]);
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

export function markClipboardCopiedOne(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    thenAfter(
      updateClipboardPanel(model, panel, { copiedId: just(id) }),
      COPIED_MARK_MS,
      `copied:${id}`,
      { kind: "ClipboardClearCopiedOne", id },
    ),
  );
}

export function clearClipboardCopiedOne(model: ContentModel, id: ClipId): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    Maybe.contains(panel.copiedId, id)
      ? updateClipboardPanel(model, panel, { copiedId: nothing() })
      : noCmd(model),
  );
}

export function batchCopyClipboard(model: ContentModel): ContentTransition {
  return withClipboardPanel(model, (panel) => {
    const byId = new Map(model.clips.map((it) => [it.id, it.text]));
    const sep = COPY_SEPS.find((s) => s.id === model.copySepId) ?? COPY_SEPS[0];
    const combined = panel.selectedIds
      .map((id) => byId.get(id))
      .filter((t): t is string => typeof t === "string")
      .join(sep?.value ?? "\n\n");
    return combined ? withCmds(model, [{ kind: "CopyBatchClips", text: combined }]) : noCmd(model);
  });
}

export function markClipboardBatchCopied(
  model: ContentModel,
  charCount: number,
): ContentTransition {
  return withClipboardPanel(model, (panel) =>
    thenAfter(
      updateClipboardPanel(model, panel, { batchCopiedChars: just(charCount) }),
      BATCH_COPIED_MARK_MS,
      "copied:batch",
      { kind: "ClipboardClearBatchCopied" },
    ),
  );
}

export function clearClipboardBatchCopied(model: ContentModel): ContentTransition {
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
        msg: { kind: "DeleteClipCommitted", id },
      },
    ]);
  });
}

export function commitDeleteClip(model: ContentModel, id: ClipId): ContentTransition {
  const nextItems = model.clips.filter((item) => item.id !== id);
  const nextPanel =
    model.panel.kind === "clipboard"
      ? {
          ...model.panel,
          focusedId: reconcileFocusedId(nextItems, model.panel.searchQuery, model.panel.focusedId),
          removingIds: model.panel.removingIds.filter((x) => x !== id),
          selectedIds: model.panel.selectedIds.filter((x) => x !== id),
          previewId: Maybe.contains(model.panel.previewId, id)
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
    [{ kind: "SendRuntimeMessage", message: { kind: "clips:delete", id } }],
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
