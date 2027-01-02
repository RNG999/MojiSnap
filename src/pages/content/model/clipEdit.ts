import {
  replaceClipText,
  revertClipTextToExtracted,
  type ClipItem,
  type DraftSide,
} from "../../../entities/clip";
import {
  just,
  maybe,
  noCmd,
  nothing,
  toMaybe,
  withCmds,
  type ClipId,
  type Maybe,
  type Transition,
} from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ClipPanelState, ContentModel } from "./state";

type ContentTransition = Transition<ContentModel, ContentCmd>;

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

function previewedClip(model: ContentModel, panel: ClipPanelState): Maybe<ClipItem> {
  return maybe(panel.previewId, nothing(), (id) =>
    toMaybe(model.clips.find((item) => item.id === id)),
  );
}

/** The draft is kept only while the clip it replaces is the one previewed. */
export function dropEditDraftWithoutPreview(
  clips: readonly ClipItem[],
  panel: ClipPanelState,
): ClipPanelState {
  const previewed = maybe(panel.previewId, false, (id) => clips.some((item) => item.id === id));
  return previewed ? panel : { ...panel, editDraft: nothing() };
}

export function startClipEdit(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) =>
    maybe(previewedClip(model, panel), noCmd(model), (item) =>
      updateClipPanel(model, panel, {
        editDraft: just({ text: item.text, startedFrom: item.text, side: "mine" }),
      }),
    ),
  );
}

export function changeClipEditDraft(model: ContentModel, text: string): ContentTransition {
  return withClipPanel(model, (panel) =>
    maybe(panel.editDraft, noCmd(model), (draft) =>
      updateClipPanel(model, panel, { editDraft: just({ ...draft, text }) }),
    ),
  );
}

export function showDraftSide(model: ContentModel, side: DraftSide): ContentTransition {
  return withClipPanel(model, (panel) =>
    maybe(panel.editDraft, noCmd(model), (draft) =>
      updateClipPanel(model, panel, { editDraft: just({ ...draft, side }) }),
    ),
  );
}

export function cancelClipEdit(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => updateClipPanel(model, panel, { editDraft: nothing() }));
}

function withClipReplaced(model: ContentModel, next: ClipItem): ContentModel {
  return { ...model, clips: model.clips.map((item) => (item.id === next.id ? next : item)) };
}

/** An empty draft is not saved; a draft equal to the clip's text only ends the editing. */
export function saveClipEdit(model: ContentModel): ContentTransition {
  return withClipPanel(model, (panel) => {
    const item = previewedClip(model, panel);
    if (item.kind === "nothing" || panel.editDraft.kind === "nothing") {
      return noCmd(model);
    }
    const { text } = panel.editDraft.value;
    if (text.length === 0) {
      return noCmd(model);
    }
    const closed: ClipPanelState = { ...panel, editDraft: nothing() };
    return text === item.value.text
      ? noCmd({ ...model, panel: closed })
      : withCmds({ ...withClipReplaced(model, replaceClipText(item.value, text)), panel: closed }, [
          { kind: "clips:edit", id: item.value.id, text },
        ]);
  });
}

export function revertClipToExtracted(model: ContentModel, id: ClipId): ContentTransition {
  const item = toMaybe(model.clips.find((it) => it.id === id));
  if (item.kind === "nothing" || item.value.extractedText.kind === "nothing") {
    return noCmd(model);
  }
  const reverted = withClipReplaced(model, revertClipTextToExtracted(item.value));
  return withCmds(
    reverted.panel.kind === "clips"
      ? { ...reverted, panel: { ...reverted.panel, editDraft: nothing() } }
      : reverted,
    [{ kind: "clips:revertToExtracted", id }],
  );
}
