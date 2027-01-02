import {
  replaceClipText,
  revertClipTextToExtracted,
  type ClipItem,
  type ClipTextDraft,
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
import type { ContentModel } from "./state";

type ContentTransition = Transition<ContentModel, ContentCmd>;

/** Runs `fn` on the clip that is previewed; does nothing while none is. */
function withPreviewedClip(
  model: ContentModel,
  fn: (item: ClipItem, draft: Maybe<ClipTextDraft>) => ContentTransition,
): ContentTransition {
  const { panel } = model;
  if (panel.kind !== "clips") {
    return noCmd(model);
  }
  return maybe(panel.preview, noCmd(model), ({ id, draft }) =>
    maybe(toMaybe(model.clips.find((item) => item.id === id)), noCmd(model), (item) =>
      fn(item, draft),
    ),
  );
}

function withDraft(model: ContentModel, draft: Maybe<ClipTextDraft>): ContentModel {
  const { panel } = model;
  return panel.kind === "clips"
    ? {
        ...model,
        panel: {
          ...panel,
          preview: maybe(panel.preview, nothing(), ({ id }) => just({ id, draft })),
        },
      }
    : model;
}

function changeDraft(
  model: ContentModel,
  change: (draft: ClipTextDraft) => ClipTextDraft,
): ContentTransition {
  return withPreviewedClip(model, (_item, draft) =>
    maybe(draft, noCmd(model), (current) => noCmd(withDraft(model, just(change(current))))),
  );
}

function withClipReplaced(model: ContentModel, next: ClipItem): ContentModel {
  return { ...model, clips: model.clips.map((item) => (item.id === next.id ? next : item)) };
}

export function startClipEdit(model: ContentModel): ContentTransition {
  return withPreviewedClip(model, (item) =>
    noCmd(withDraft(model, just({ text: item.text, startedFrom: item.text, side: "mine" }))),
  );
}

export function changeClipEditDraft(model: ContentModel, text: string): ContentTransition {
  return changeDraft(model, (draft) => ({ ...draft, text }));
}

export function showDraftSide(model: ContentModel, side: DraftSide): ContentTransition {
  return changeDraft(model, (draft) => ({ ...draft, side }));
}

export function cancelClipEdit(model: ContentModel): ContentTransition {
  return noCmd(withDraft(model, nothing()));
}

/** An empty draft is not saved; a draft equal to the clip's text only ends the editing. */
export function saveClipEdit(model: ContentModel): ContentTransition {
  return withPreviewedClip(model, (item, draft) =>
    maybe(draft, noCmd(model), ({ text }) => {
      if (text.length === 0) {
        return noCmd(model);
      }
      const closed = withDraft(model, nothing());
      return text === item.text
        ? noCmd(closed)
        : withCmds(withClipReplaced(closed, replaceClipText(item, text)), [
            { kind: "clips:edit", id: item.id, text },
          ]);
    }),
  );
}

export function revertClipToExtracted(model: ContentModel, id: ClipId): ContentTransition {
  const edited = model.clips.find(
    (item) => item.id === id && maybe(item.extractedText, false, () => true),
  );
  return maybe(toMaybe(edited), noCmd(model), (item) =>
    withCmds(withDraft(withClipReplaced(model, revertClipTextToExtracted(item)), nothing()), [
      { kind: "clips:revertToExtracted", id },
    ]),
  );
}
