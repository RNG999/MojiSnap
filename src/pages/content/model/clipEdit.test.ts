import { describe, expect, it } from "vitest";
import { isDraftOutdated, type ClipItem, type ClipTextDraft } from "../../../entities/clip";
import { asClipId, just, maybe, nothing, type Maybe } from "../../../shared/model";
import {
  cancelClipEdit,
  changeClipEditDraft,
  revertClipToExtracted,
  saveClipEdit,
  showDraftSide,
  startClipEdit,
} from "./clipEdit";
import { closeClipPreview, finishClipRemoval, toggleClipPreview } from "./clipPanel";
import { keydownToMsg } from "./keymap";
import { INITIAL_CLIP_PANEL, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { updateContent } from "./update";

const c1 = asClipId("clip-1");
const c2 = asClipId("clip-2");

const clip = (id: typeof c1, text: string): ClipItem => ({
  id,
  text,
  thumb: nothing(),
  createdAt: 1,
  extractedText: nothing(),
});

const open: ContentModel = {
  ...INITIAL_CONTENT_MODEL,
  clips: [clip(c1, "recognized"), clip(c2, "other")],
  panel: INITIAL_CLIP_PANEL,
};

const [previewing] = toggleClipPreview(open, c1);
const [editing] = startClipEdit(previewing);
const typed = (text: string): ContentModel => changeClipEditDraft(editing, text)[0];
const draftIn = (model: ContentModel): Maybe<ClipTextDraft> =>
  model.panel.kind === "clips"
    ? maybe(model.panel.preview, nothing(), (preview) => preview.draft)
    : nothing();
const draftOf = (model: ContentModel): Maybe<string> =>
  model.panel.kind === "clips"
    ? maybe(draftIn(model), nothing(), (draft) => just(draft.text))
    : nothing();

describe("editing the previewed clip", () => {
  it("starts from the clip's text, and only while a clip is previewed", () => {
    expect(draftOf(editing)).toEqual(just("recognized"));
    expect(startClipEdit(open)).toEqual([open, []]);
    expect(startClipEdit(INITIAL_CONTENT_MODEL)).toEqual([INITIAL_CONTENT_MODEL, []]);
    expect(changeClipEditDraft(previewing, "x")).toEqual([previewing, []]);
  });

  it("saves the draft to the clip at once and asks the background to store it", () => {
    const [saved, cmds] = saveClipEdit(typed("corrected"));
    expect(cmds).toEqual([{ kind: "clips:edit", id: c1, text: "corrected" }]);
    expect(saved.clips[0]).toEqual({
      ...clip(c1, "corrected"),
      extractedText: just("recognized"),
    });
    expect(saved.clips[1]).toEqual(clip(c2, "other"));
    expect(draftOf(saved)).toEqual(nothing());
  });

  it("does not save an empty draft, and stores nothing for a draft that changed nothing", () => {
    const empty = typed("");
    expect(saveClipEdit(empty)).toEqual([empty, []]);
    const [unchanged, cmds] = saveClipEdit(editing);
    expect(cmds).toEqual([]);
    expect(unchanged).toEqual(previewing);
  });

  it("gives the draft up on cancel, and whenever the preview leaves the clip", () => {
    const drafted = typed("half");
    expect(cancelClipEdit(drafted)[0]).toEqual(previewing);
    expect(draftOf(closeClipPreview(drafted)[0])).toEqual(nothing());
    expect(draftOf(toggleClipPreview(drafted, c2)[0])).toEqual(nothing());
    expect(draftOf(finishClipRemoval(drafted, c1)[0])).toEqual(nothing());
    expect(draftOf(finishClipRemoval(drafted, c2)[0])).toEqual(just("half"));
    const [gone] = updateContent(drafted, { kind: "ClipsChanged", items: [clip(c2, "other")] });
    expect(draftOf(gone)).toEqual(nothing());
    const [kept] = updateContent(drafted, { kind: "ClipsChanged", items: drafted.clips });
    expect(draftOf(kept)).toEqual(just("half"));
  });

  it("keeps what the editing started from, so that a change made elsewhere can be told", () => {
    const drafted = typed("half");
    const draft = draftIn(drafted);
    expect(draft).toEqual(just({ text: "half", startedFrom: "recognized", side: "mine" }));
    const [looking] = showDraftSide(drafted, "latest");
    expect(draftIn(looking)).toEqual(
      just({ text: "half", startedFrom: "recognized", side: "latest" }),
    );
    expect(showDraftSide(previewing, "latest")).toEqual([previewing, []]);
    const elsewhere = [clip(c1, "changed elsewhere"), clip(c2, "other")];
    const [behind] = updateContent(drafted, { kind: "ClipsChanged", items: elsewhere });
    const shown = behind.clips[0] ?? clip(c1, "");
    expect(maybe(draft, false, (d) => isDraftOutdated(d, shown))).toBe(true);
    expect(maybe(draft, true, (d) => isDraftOutdated(d, clip(c1, "recognized")))).toBe(false);
    expect(draftOf(behind)).toEqual(just("half"));
    expect(saveClipEdit(behind)[1]).toEqual([{ kind: "clips:edit", id: c1, text: "half" }]);
  });

  it("brings the extracted text back, and asks nothing for a clip that was never edited", () => {
    const [saved] = saveClipEdit(typed("corrected"));
    const [reverted, cmds] = revertClipToExtracted(startClipEdit(saved)[0], c1);
    expect(cmds).toEqual([{ kind: "clips:revertToExtracted", id: c1 }]);
    expect(reverted.clips).toEqual(open.clips);
    expect(draftOf(reverted)).toEqual(nothing());
    expect(revertClipToExtracted(saved, c2)).toEqual([saved, []]);
    expect(revertClipToExtracted(saved, asClipId("missing"))).toEqual([saved, []]);
  });

  it("leaves every key to the text but Escape and Enter with a modifier", () => {
    for (const key of ["ArrowUp", "ArrowDown", "Enter", " ", "p", "s", "/"]) {
      expect(keydownToMsg(editing, key, false, true), key).toEqual(nothing());
    }
    expect(keydownToMsg(editing, "Escape", false, true)).toEqual(
      just({ kind: "ClipPanel", msg: { kind: "CancelEdit" } }),
    );
    expect(keydownToMsg(editing, "Enter", true, true)).toEqual(
      just({ kind: "ClipPanel", msg: { kind: "SaveEdit" } }),
    );
    expect(keydownToMsg(previewing, "Escape", false, false)).toEqual(
      just({ kind: "ClipPanel", msg: { kind: "ClosePreview" } }),
    );
  });
});
