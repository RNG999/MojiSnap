import { COPY_SEPS, getVisibleClips, type ClipItem } from "../../../entities/clip";
import {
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
import type { ContentModel } from "./state";

function reconcileFocusedId(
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

export function setClipboardSearch(
  model: ContentModel,
  query: string,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const focusedId = reconcileFocusedId(model.clips, query, model.panel.focusedId);
  return noCmd({ ...model, panel: { ...model.panel, searchQuery: query, focusedId } });
}

export function clearClipboardSearch(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard" || model.panel.searchQuery.length === 0) {
    return noCmd(model);
  }
  const focusedId = reconcileFocusedId(model.clips, "", model.panel.focusedId);
  return noCmd({ ...model, panel: { ...model.panel, searchQuery: "", focusedId } });
}

function computeNextFocusIndex(currentIdx: number, length: number, delta: -1 | 1): number {
  if (currentIdx === -1) {
    return delta > 0 ? 0 : length - 1;
  }
  return Math.max(0, Math.min(length - 1, currentIdx + delta));
}

export function moveClipboardFocus(
  model: ContentModel,
  delta: -1 | 1,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const visible = getVisibleClips(model.clips, model.panel.searchQuery);
  if (visible.length === 0) {
    return noCmd({ ...model, panel: { ...model.panel, focusedId: nothing() } });
  }
  const currentIdx = maybe(
    -1,
    (id) => visible.findIndex((item) => item.id === id),
    model.panel.focusedId,
  );
  const nextItem = visible[computeNextFocusIndex(currentIdx, visible.length, delta)];
  return noCmd({
    ...model,
    panel: { ...model.panel, focusedId: nextItem ? just(nextItem.id) : nothing() },
  });
}

export function activateFocusedClip(
  model: ContentModel,
  mode: "copy" | "preview" | "select",
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const panel = model.panel;
  const visible = getVisibleClips(model.clips, panel.searchQuery);
  const target = maybe<ClipId, Maybe<ClipItem>>(
    nothing(),
    (id) => {
      const found = visible.find((item) => item.id === id);
      return found ? just(found) : nothing();
    },
    panel.focusedId,
  );
  return maybe<ClipItem, Transition<ContentModel, ContentCmd>>(
    noCmd(model),
    (item) => {
      if (mode === "copy") {
        return withCmds(model, [{ kind: "CopyClipItem", id: item.id, text: item.text }]);
      }
      if (mode === "preview") {
        const previewId = Maybe.contains(panel.previewId, item.id)
          ? nothing<ClipId>()
          : just(item.id);
        return noCmd({ ...model, panel: { ...panel, previewId } });
      }
      const cur = panel.selectedIds;
      const selectedIds = cur.includes(item.id)
        ? cur.filter((x) => x !== item.id)
        : [...cur, item.id];
      return noCmd({ ...model, panel: { ...panel, selectedIds } });
    },
    target,
  );
}

export function focusClipboardSearch(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return withCmds(model, [{ kind: "FocusClipboardSearch" }]);
}

export function blurClipboardSearch(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return withCmds(model, [{ kind: "BlurClipboardSearch" }]);
}

export function toggleClipboardSelect(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const cur = model.panel.selectedIds;
  const selectedIds = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  return noCmd({ ...model, panel: { ...model.panel, selectedIds, focusedId: nothing() } });
}

export function clearClipboardSelection(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, selectedIds: [] } });
}

export function toggleClipboardPreview(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const same = Maybe.contains(model.panel.previewId, id);
  return noCmd({
    ...model,
    panel: { ...model.panel, previewId: same ? nothing() : just(id), focusedId: nothing() },
  });
}

export function closeClipboardPreview(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, previewId: nothing() } });
}

export function copyClipboardOne(
  model: ContentModel,
  item: ClipItem,
): Transition<ContentModel, ContentCmd> {
  const nextModel =
    model.panel.kind === "clipboard"
      ? { ...model, panel: { ...model.panel, focusedId: nothing() } }
      : model;
  return withCmds(nextModel, [{ kind: "CopyClipItem", id: item.id, text: item.text }]);
}

export function markClipboardCopiedOne(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, copiedId: just(id) } });
}

export function clearClipboardCopiedOne(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind === "clipboard" && Maybe.contains(model.panel.copiedId, id)) {
    return noCmd({ ...model, panel: { ...model.panel, copiedId: nothing() } });
  }
  return noCmd(model);
}

export function batchCopyClipboard(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const valid = new Set(model.clips.map((it) => it.id));
  const activeIds = model.panel.selectedIds.filter((id) => valid.has(id));
  if (activeIds.length === 0) {
    return noCmd(model);
  }
  const byId = new Map(model.clips.map((it) => [it.id, it.text]));
  const sep = COPY_SEPS.find((s) => s.id === model.copySepId) ?? COPY_SEPS[0];
  const combined = activeIds
    .map((id) => byId.get(id))
    .filter((t): t is string => typeof t === "string")
    .join(sep?.value ?? "\n\n");
  if (!combined) {
    return noCmd(model);
  }
  return withCmds(model, [{ kind: "CopyBatchClips", text: combined }]);
}

export function markClipboardBatchCopied(
  model: ContentModel,
  charCount: number,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    panel: { ...model.panel, batchCopiedChars: just(charCount) },
  });
}

export function clearClipboardBatchCopied(
  model: ContentModel,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, batchCopiedChars: nothing() } });
}

export function startDeleteClip(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  const removingIds = model.panel.removingIds.includes(id)
    ? model.panel.removingIds
    : [...model.panel.removingIds, id];
  return withCmds({ ...model, panel: { ...model.panel, removingIds } }, [
    { kind: "ScheduleDeleteClip", id, delayMs: 140 },
  ]);
}

export function commitDeleteClip(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  const nextItems = model.clips.filter((item) => item.id !== id);
  const nextPanel =
    model.panel.kind === "clipboard"
      ? {
          ...model.panel,
          focusedId: Maybe.contains(model.panel.focusedId, id)
            ? nothing<ClipId>()
            : model.panel.focusedId,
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
    [{ kind: "SendRuntimeMessage", message: { type: "clips:delete", id } }],
  );
}

export function zoomClipboardThumbnail(
  model: ContentModel,
  src: string,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, zoomedThumbnail: just(src) } });
}

export function closeClipboardZoom(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, zoomedThumbnail: nothing() } });
}
