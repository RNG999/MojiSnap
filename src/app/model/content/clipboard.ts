import { COPY_SEPS, type ClipItem } from "../../../entities/clip";
import { CLIP_STORAGE_KEY } from "../../../shared/config";
import {
  just,
  noCmd,
  nothing,
  withCmds,
  type ClipId,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ContentModel } from "./state";

export function toggleClipboardSelect(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  const cur = model.clipboard.selectedIds;
  const selectedIds = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  return noCmd({ ...model, clipboard: { ...model.clipboard, selectedIds } });
}

export function clearClipboardSelection(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, clipboard: { ...model.clipboard, selectedIds: [] } });
}

export function toggleClipboardPreview(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  const same = model.clipboard.previewId.kind === "just" && model.clipboard.previewId.value === id;
  return noCmd({
    ...model,
    clipboard: { ...model.clipboard, previewId: same ? nothing() : just(id) },
  });
}

export function closeClipboardPreview(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, clipboard: { ...model.clipboard, previewId: nothing() } });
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
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, clipboard: { ...model.clipboard, copiedId: just(id) } });
}

export function clearClipboardCopiedOne(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.clipboard.copiedId.kind === "just" && model.clipboard.copiedId.value === id) {
    return noCmd({ ...model, clipboard: { ...model.clipboard, copiedId: nothing() } });
  }
  return noCmd(model);
}

export function batchCopyClipboard(model: ContentModel): Transition<ContentModel, ContentCmd> {
  const valid = new Set(model.clips.map((it) => it.id));
  const activeIds = model.clipboard.selectedIds.filter((id) => valid.has(id));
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
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({
    ...model,
    clipboard: { ...model.clipboard, batchCopiedChars: just(charCount) },
  });
}

export function clearClipboardBatchCopied(
  model: ContentModel,
): Transition<ContentModel, ContentCmd> {
  return noCmd({ ...model, clipboard: { ...model.clipboard, batchCopiedChars: nothing() } });
}

export function startDeleteClip(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  const removingIds = model.clipboard.removingIds.includes(id)
    ? model.clipboard.removingIds
    : [...model.clipboard.removingIds, id];
  return withCmds({ ...model, clipboard: { ...model.clipboard, removingIds } }, [
    { kind: "ScheduleDeleteClip", id, delayMs: 140 },
  ]);
}

export function commitDeleteClip(
  model: ContentModel,
  id: ClipId,
): Transition<ContentModel, ContentCmd> {
  const nextItems = model.clips.filter((item) => item.id !== id);
  const nextRemoving = model.clipboard.removingIds.filter((x) => x !== id);
  const nextSelected = model.clipboard.selectedIds.filter((x) => x !== id);
  const nextPreview =
    model.clipboard.previewId.kind === "just" && model.clipboard.previewId.value === id
      ? nothing<ClipId>()
      : model.clipboard.previewId;
  return withCmds(
    {
      ...model,
      clips: nextItems,
      clipboard: {
        ...model.clipboard,
        removingIds: nextRemoving,
        selectedIds: nextSelected,
        previewId: nextPreview,
      },
    },
    [{ kind: "WriteLocalStorage", items: { [CLIP_STORAGE_KEY]: nextItems } }],
  );
}

export function zoomClipboardImage(
  model: ContentModel,
  src: string,
): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, clipboard: { ...model.clipboard, zoomedImg: just(src) } });
}

export function closeClipboardZoom(model: ContentModel): Transition<ContentModel, ContentCmd> {
  if (model.panel !== "clipboard") {
    return noCmd(model);
  }
  return noCmd({ ...model, clipboard: { ...model.clipboard, zoomedImg: nothing() } });
}
