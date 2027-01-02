import { describe, expect, it } from "vitest";
import { COPY_SEP_STORAGE_KEY } from "../../../shared/config";
import { asClipId, asJobId, nothing, withCmds, type Transition } from "../../../shared/model";
import type { ClipboardMsg } from "../../../widgets/clipboard/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";
import {
  clearClipboardSearch,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  setClipCursor,
  setClipboardSearch,
  startCopyClip,
  startCopySelectedClips,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
  zoomClipboardThumbnail,
} from "./clipboard";
import type { ContentCmd } from "./cmd";
import { updateFromClipboard, updateFromOverlay, updateFromToast } from "./fromViews";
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
  closeClipboard,
  closeOverlay,
  openClipboard,
  openOverlay,
} from "./panel";
import { INITIAL_CLIPBOARD_PANEL, INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { clickOkToast } from "./toast";

type Step = Transition<ContentModel, ContentCmd>;
type Cases<Msg extends { readonly kind: string }> = {
  readonly [K in Msg["kind"]]: readonly [Extract<Msg, { readonly kind: K }>, Step];
};

const c1 = asClipId("clip-1");
const c2 = asClipId("clip-2");
const j1 = asJobId("job-1");
const clip = { id: c1, text: "hello", thumb: nothing(), createdAt: 100 };
const clips = [clip, { id: c2, text: "help", thumb: nothing(), createdAt: 200 }];

function after(
  model: ContentModel,
  steps: readonly ((model: ContentModel) => Step)[],
): ContentModel {
  return steps.reduce((current, step) => step(current)[0], model);
}

describe("the messages of the views", () => {
  it("steps for each message of the clipboard panel as the function named for it", () => {
    const model = after({ ...INITIAL_CONTENT_MODEL, clips }, [
      openClipboard,
      (m) => setClipboardSearch(m, "hel"),
      (m) => toggleClipboardSelect(m, c1),
      (m) => toggleClipboardPreview(m, c1),
      (m) => zoomClipboardThumbnail(m, "x"),
    ]);
    const cases: Cases<ClipboardMsg> = {
      ChangeCopySep: [
        { kind: "ChangeCopySep", copySepId: "none" },
        withCmds({ ...model, copySepId: "none" }, [
          { kind: "WriteLocalExtensionStorage", items: { [COPY_SEP_STORAGE_KEY]: "none" } },
        ]),
      ],
      ClearClips: [
        { kind: "ClearClips" },
        withCmds({ ...model, clips: [], panel: INITIAL_CLIPBOARD_PANEL }, [
          { kind: "clips:clear" },
        ]),
      ],
      CancelJob: [{ kind: "CancelJob", jobId: j1 }, handleCancelJob(model, j1)],
      DeleteClip: [{ kind: "DeleteClip", id: c1 }, startDeleteClip(model, c1)],
      StartOcr: [{ kind: "StartOcr" }, openOverlay(model)],
      Close: [{ kind: "Close" }, closeClipboard(model)],
      ChangeSearch: [{ kind: "ChangeSearch", query: "he" }, setClipboardSearch(model, "he")],
      ClearSearch: [{ kind: "ClearSearch" }, clearClipboardSearch(model)],
      ToggleSelect: [{ kind: "ToggleSelect", id: c2 }, toggleClipboardSelect(model, c2)],
      ClearSelection: [{ kind: "ClearSelection" }, clearClipboardSelection(model)],
      SetClipCursor: [{ kind: "SetClipCursor", id: c2 }, setClipCursor(model, c2)],
      TogglePreview: [{ kind: "TogglePreview", id: c2 }, toggleClipboardPreview(model, c2)],
      ClosePreview: [{ kind: "ClosePreview" }, closeClipboardPreview(model)],
      CopyClip: [{ kind: "CopyClip", item: clip }, startCopyClip(model, clip)],
      CopySelectedClips: [{ kind: "CopySelectedClips" }, startCopySelectedClips(model)],
      Zoom: [{ kind: "Zoom", src: "y" }, zoomClipboardThumbnail(model, "y")],
      CloseZoom: [{ kind: "CloseZoom" }, closeClipboardZoom(model)],
    };
    for (const [msg, expected] of Object.values(cases)) {
      expect(updateFromClipboard(model, msg), msg.kind).toEqual(expected);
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
      OpenClipboard: [{ kind: "OpenClipboard" }, openClipboard(model)],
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
