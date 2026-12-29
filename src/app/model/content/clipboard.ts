import { COPY_SEPS, type ClipItem } from "../../../entities/clip";
import {
  just,
  Maybe,
  noCmd,
  nothing,
  withCmds,
  type ClipId,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ContentModel } from "./state";

export function setClipboardSearch(
  model: ContentModel,
  query: string,
): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, searchQuery: query } });
}

export function clearClipboardSearch(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel.kind !== "clipboard" || model.panel.searchQuery.length === 0) {
    return noCmd(model);
  }
  return noCmd({ ...model, panel: { ...model.panel, searchQuery: "" } });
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
  return noCmd({ ...model, panel: { ...model.panel, selectedIds } });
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
    panel: { ...model.panel, previewId: same ? nothing() : just(id) },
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
  return withCmds(model, [{ kind: "CopyClipItem", id: item.id, text: item.text }]);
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
