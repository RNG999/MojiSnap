import { describe, expect, it } from "vitest";
import { asClipId, asJobId, nothing, type Transition } from "../../../shared/model";
import type { ClipboardMsg } from "../../../widgets/clipboard/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import {
  clearClipboardSearch,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  focusClip,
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
import { changeDir, closeClipboard, closeOverlay, openClipboard, openOverlay } from "./panel";
import { INITIAL_CONTENT_MODEL, type ContentModel } from "./state";
import { clickOkToast } from "./toast";

type Step = Transition<ContentModel, ContentCmd>;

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
    const cases: readonly (readonly [ClipboardMsg, Step])[] = [
      [{ kind: "CancelJob", jobId: j1 }, handleCancelJob(model, j1)],
      [{ kind: "DeleteClip", id: c1 }, startDeleteClip(model, c1)],
      [{ kind: "StartOcr" }, openOverlay(model)],
      [{ kind: "Close" }, closeClipboard(model)],
      [{ kind: "ChangeSearch", query: "he" }, setClipboardSearch(model, "he")],
      [{ kind: "ClearSearch" }, clearClipboardSearch(model)],
      [{ kind: "ToggleSelect", id: c2 }, toggleClipboardSelect(model, c2)],
      [{ kind: "ClearSelection" }, clearClipboardSelection(model)],
      [{ kind: "FocusClip", id: c2 }, focusClip(model, c2)],
      [{ kind: "TogglePreview", id: c2 }, toggleClipboardPreview(model, c2)],
      [{ kind: "ClosePreview" }, closeClipboardPreview(model)],
      [{ kind: "CopyClip", item: clip }, startCopyClip(model, clip)],
      [{ kind: "CopySelectedClips" }, startCopySelectedClips(model)],
      [{ kind: "Zoom", src: "y" }, zoomClipboardThumbnail(model, "y")],
      [{ kind: "CloseZoom" }, closeClipboardZoom(model)],
    ];
    for (const [msg, expected] of cases) {
      expect(updateFromClipboard(model, msg), msg.kind).toEqual(expected);
    }
    const steps = cases.map(([, expected]) => JSON.stringify(expected));
    expect(new Set(steps).size).toBe(steps.length);
  });

  it("steps for each message of the overlay as the function named for it", () => {
    const model = after(INITIAL_CONTENT_MODEL, [openOverlay, (m) => overlayPointerDown(m, 10, 10)]);
    const cases: readonly (readonly [OverlayMsg, Step])[] = [
      [{ kind: "ChangeDir", dir: "v" }, changeDir(model, "v")],
      [{ kind: "TogglePanel" }, toggleOverlayPanel(model)],
      [{ kind: "PointerDown", x: 20, y: 20 }, overlayPointerDown(model, 20, 20)],
      [{ kind: "PointerMove", x: 50, y: 60 }, overlayPointerMove(model, 50, 60)],
      [{ kind: "PointerUp", x: 80, y: 90 }, overlayPointerUp(model, 80, 90)],
      [{ kind: "PointerCancel" }, overlayPointerCancel(model)],
      [{ kind: "HideGuide" }, overlayHideGuide(model)],
      [{ kind: "OpenClipboard" }, openClipboard(model)],
      [{ kind: "Close" }, closeOverlay(model)],
    ];
    for (const [msg, expected] of cases) {
      expect(updateFromOverlay(model, msg), msg.kind).toEqual(expected);
    }
    const steps = cases.map(([, expected]) => JSON.stringify(expected));
    expect(new Set(steps).size).toBe(steps.length);
  });

  it("steps for each message of a toast as the function named for it", () => {
    expect(updateFromToast(INITIAL_CONTENT_MODEL, { kind: "CancelJob", id: "job-1" })).toEqual(
      handleCancelJob(INITIAL_CONTENT_MODEL, j1),
    );
    expect(updateFromToast(INITIAL_CONTENT_MODEL, { kind: "ClickOk", id: "job-1" })).toEqual(
      clickOkToast(INITIAL_CONTENT_MODEL, "job-1"),
    );
  });
});
