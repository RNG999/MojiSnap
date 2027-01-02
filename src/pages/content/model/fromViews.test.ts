import { describe, expect, it } from "vitest";
import { COPY_SEP_STORAGE_KEY } from "../../../shared/config";
import { asClipId, asJobId, just, nothing, withCmds, type Transition } from "../../../shared/model";
import type { ClipPanelMsg } from "../../../widgets/clips/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";
import {
  cancelClipEdit,
  changeClipEditDraft,
  revertClipToExtracted,
  saveClipEdit,
  showDraftSide,
  startClipEdit,
} from "./clipEdit";
import {
  clearClipSearch,
  clearClipSelection,
  closeClipPreview,
  closeClipZoom,
  setClipCursor,
  setClipSearch,
  startCopyClip,
  startCopySelectedClips,
  startDeleteClip,
  toggleClipPreview,
  toggleClipSelect,
  zoomClipThumbnail,
} from "./clipPanel";
import type { ContentCmd } from "./cmd";
import { updateFromClipPanel, updateFromOverlay, updateFromToast } from "./fromViews";
import { handleCancelJob } from "./ocr";
import {
  overlayHideGuide,
  overlayPointerCancel,
  overlayPointerDown,
  overlayPointerMove,
  overlayPointerUp,
  toggleOverlayPanel,
} from "./overlay";
import {
  changeWritingMode,
  closeClipPanel,
  closeOverlay,
  openClipPanel,
  openOverlay,
} from "./panel";
import { INITIAL_CLIP_PANEL, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { clickOkToast } from "./toast";

type Step = Transition<ContentModel, ContentCmd>;
type Cases<Msg extends { readonly kind: string }> = {
  readonly [K in Msg["kind"]]: readonly [Extract<Msg, { readonly kind: K }>, Step];
};

const c1 = asClipId("clip-1");
const c2 = asClipId("clip-2");
const j1 = asJobId("job-1");
const clip = { id: c1, text: "hello", thumb: nothing(), createdAt: 100, extractedText: nothing() };
const clips = [
  clip,
  { id: c2, text: "help", thumb: nothing(), createdAt: 200, extractedText: just("he1p") },
];

function after(
  model: ContentModel,
  steps: readonly ((model: ContentModel) => Step)[],
): ContentModel {
  return steps.reduce((current, step) => step(current)[0], model);
}

describe("the messages of the views", () => {
  it("steps for each message of the clip panel as the function named for it", () => {
    const model = after({ ...INITIAL_CONTENT_MODEL, clips }, [
      openClipPanel,
      (m) => setClipSearch(m, "hel"),
      (m) => toggleClipSelect(m, c1),
      (m) => toggleClipPreview(m, c1),
      (m) => zoomClipThumbnail(m, "x"),
      startClipEdit,
      (m) => changeClipEditDraft(m, "hullo"),
    ]);
    const cases: Cases<ClipPanelMsg> = {
      ChangeCopySep: [
        { kind: "ChangeCopySep", copySepId: "none" },
        withCmds({ ...model, copySepId: "none" }, [
          { kind: "WriteLocalExtensionStorage", items: { [COPY_SEP_STORAGE_KEY]: "none" } },
        ]),
      ],
      ClearClips: [
        { kind: "ClearClips" },
        withCmds({ ...model, clips: [], panel: INITIAL_CLIP_PANEL }, [{ kind: "clips:clear" }]),
      ],
      CancelJob: [{ kind: "CancelJob", jobId: j1 }, handleCancelJob(model, j1)],
      DeleteClip: [{ kind: "DeleteClip", id: c1 }, startDeleteClip(model, c1)],
      StartOcr: [{ kind: "StartOcr" }, openOverlay(model)],
      Close: [{ kind: "Close" }, closeClipPanel(model)],
      ChangeSearch: [{ kind: "ChangeSearch", query: "he" }, setClipSearch(model, "he")],
      ClearSearch: [{ kind: "ClearSearch" }, clearClipSearch(model)],
      ToggleSelect: [{ kind: "ToggleSelect", id: c2 }, toggleClipSelect(model, c2)],
      ClearSelection: [{ kind: "ClearSelection" }, clearClipSelection(model)],
      SetClipCursor: [{ kind: "SetClipCursor", id: c2 }, setClipCursor(model, c2)],
      TogglePreview: [{ kind: "TogglePreview", id: c2 }, toggleClipPreview(model, c2)],
      ClosePreview: [{ kind: "ClosePreview" }, closeClipPreview(model)],
      StartEdit: [{ kind: "StartEdit" }, startClipEdit(model)],
      ChangeEditDraft: [{ kind: "ChangeEditDraft", text: "hi" }, changeClipEditDraft(model, "hi")],
      ShowDraftSide: [{ kind: "ShowDraftSide", side: "latest" }, showDraftSide(model, "latest")],
      SaveEdit: [{ kind: "SaveEdit" }, saveClipEdit(model)],
      CancelEdit: [{ kind: "CancelEdit" }, cancelClipEdit(model)],
      RevertToExtracted: [{ kind: "RevertToExtracted", id: c2 }, revertClipToExtracted(model, c2)],
      CopyClip: [{ kind: "CopyClip", item: clip }, startCopyClip(model, clip)],
      CopySelectedClips: [{ kind: "CopySelectedClips" }, startCopySelectedClips(model)],
      Zoom: [{ kind: "Zoom", src: "y" }, zoomClipThumbnail(model, "y")],
      CloseZoom: [{ kind: "CloseZoom" }, closeClipZoom(model)],
    };
    for (const [msg, expected] of Object.values(cases)) {
      expect(updateFromClipPanel(model, msg), msg.kind).toEqual(expected);
    }
    const steps = Object.values(cases).map(([, expected]) => JSON.stringify(expected));
    expect(new Set(steps).size).toBe(steps.length);
  });

  it("steps for each message of the overlay as the function named for it", () => {
    const model = after(INITIAL_CONTENT_MODEL, [openOverlay, (m) => overlayPointerDown(m, 10, 10)]);
    const cases: Cases<OverlayMsg> = {
      ChangeWritingMode: [
        { kind: "ChangeWritingMode", writingMode: "v" },
        changeWritingMode(model, "v"),
      ],
      TogglePanel: [{ kind: "TogglePanel" }, toggleOverlayPanel(model)],
      PointerDown: [{ kind: "PointerDown", x: 20, y: 20 }, overlayPointerDown(model, 20, 20)],
      PointerMove: [{ kind: "PointerMove", x: 50, y: 60 }, overlayPointerMove(model, 50, 60)],
      PointerUp: [{ kind: "PointerUp", x: 80, y: 90 }, overlayPointerUp(model, 80, 90)],
      PointerCancel: [{ kind: "PointerCancel" }, overlayPointerCancel(model)],
      HideGuide: [{ kind: "HideGuide" }, overlayHideGuide(model)],
      OpenClipPanel: [{ kind: "OpenClipPanel" }, openClipPanel(model)],
      Close: [{ kind: "Close" }, closeOverlay(model)],
    };
    for (const [msg, expected] of Object.values(cases)) {
      expect(updateFromOverlay(model, msg), msg.kind).toEqual(expected);
    }
    const steps = Object.values(cases).map(([, expected]) => JSON.stringify(expected));
    expect(new Set(steps).size).toBe(steps.length);
  });

  it("steps for each message of a toast as the function named for it", () => {
    const model = INITIAL_CONTENT_MODEL;
    const cases: Cases<ToastMsg> = {
      CancelJob: [{ kind: "CancelJob", id: "job-1" }, handleCancelJob(model, j1)],
      ClickOk: [{ kind: "ClickOk", id: "job-1" }, clickOkToast(model, "job-1")],
    };
    for (const [msg, expected] of Object.values(cases)) {
      expect(updateFromToast(model, msg), msg.kind).toEqual(expected);
    }
  });
});
