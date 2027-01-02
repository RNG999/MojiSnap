import { COPY_SEP_STORAGE_KEY } from "../../../shared/config";
import { isJobId, matchKind, noCmd, withCmds, type Transition } from "../../../shared/model";
import type { ClipPanelMsg } from "../../../widgets/clips/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";
import {
  startCopySelectedClips,
  clearClipSearch,
  clearClipSelection,
  closeClipPreview,
  closeClipZoom,
  startCopyClip,
  setClipCursor,
  setClipSearch,
  startDeleteClip,
  toggleClipPreview,
  toggleClipSelect,
  zoomClipThumbnail,
} from "./clipPanel";
import {
  cancelClipEdit,
  changeClipEditDraft,
  revertClipToExtracted,
  saveClipEdit,
  showDraftSide,
  startClipEdit,
} from "./clipEdit";
import type { ContentCmd } from "./cmd";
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
import { INITIAL_CLIP_PANEL, type ContentModel } from "./state";
import { clickOkToast } from "./toast";

type Step = Transition<ContentModel, ContentCmd>;

export function updateFromOverlay(model: ContentModel, own: OverlayMsg): Step {
  return matchKind(own, {
    ChangeWritingMode: ({ writingMode }) => changeWritingMode(model, writingMode),
    TogglePanel: () => toggleOverlayPanel(model),
    PointerDown: ({ x, y }) => overlayPointerDown(model, x, y),
    PointerMove: ({ x, y }) => overlayPointerMove(model, x, y),
    PointerUp: ({ x, y }) => overlayPointerUp(model, x, y),
    PointerCancel: () => overlayPointerCancel(model),
    HideGuide: () => overlayHideGuide(model),
    OpenClipPanel: () => openClipPanel(model),
    Close: () => closeOverlay(model),
  });
}

export function updateFromClipPanel(model: ContentModel, own: ClipPanelMsg): Step {
  return matchKind(own, {
    ChangeCopySep: ({ copySepId }) =>
      withCmds({ ...model, copySepId }, [
        { kind: "WriteLocalExtensionStorage", items: { [COPY_SEP_STORAGE_KEY]: copySepId } },
      ]),
    CancelJob: ({ jobId }) => handleCancelJob(model, jobId),
    DeleteClip: ({ id }) => startDeleteClip(model, id),
    ClearClips: () =>
      withCmds(
        {
          ...model,
          clips: [],
          panel: model.panel.kind === "clips" ? INITIAL_CLIP_PANEL : model.panel,
        },
        [{ kind: "clips:clear" }],
      ),
    StartOcr: () => openOverlay(model),
    Close: () => closeClipPanel(model),
    ChangeSearch: ({ query }) => setClipSearch(model, query),
    ClearSearch: () => clearClipSearch(model),
    ToggleSelect: ({ id }) => toggleClipSelect(model, id),
    ClearSelection: () => clearClipSelection(model),
    SetClipCursor: ({ id }) => setClipCursor(model, id),
    TogglePreview: ({ id }) => toggleClipPreview(model, id),
    StartEdit: () => startClipEdit(model),
    ChangeEditDraft: ({ text }) => changeClipEditDraft(model, text),
    ShowDraftSide: ({ side }) => showDraftSide(model, side),
    SaveEdit: () => saveClipEdit(model),
    CancelEdit: () => cancelClipEdit(model),
    RevertToExtracted: ({ id }) => revertClipToExtracted(model, id),
    ClosePreview: () => closeClipPreview(model),
    CopyClip: ({ item }) => startCopyClip(model, item),
    CopySelectedClips: () => startCopySelectedClips(model),
    Zoom: ({ src }) => zoomClipThumbnail(model, src),
    CloseZoom: () => closeClipZoom(model),
  });
}

export function updateFromToast(model: ContentModel, own: ToastMsg): Step {
  return matchKind(own, {
    CancelJob: ({ id }) => (isJobId(id) ? handleCancelJob(model, id) : noCmd(model)),
    ClickOk: ({ id }) => clickOkToast(model, id),
  });
}
