import { COPY_SEP_STORAGE_KEY } from "../../../shared/config";
import { isJobId, matchKind, noCmd, withCmds, type Transition } from "../../../shared/model";
import type { ClipboardMsg } from "../../../widgets/clipboard/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";
import {
  startCopySelectedClips,
  clearClipboardSearch,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  startCopyClip,
  setClipCursor,
  setClipboardSearch,
  startDeleteClip,
  toggleClipboardPreview,
  toggleClipboardSelect,
  zoomClipboardThumbnail,
} from "./clipboard";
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
  closeClipboard,
  closeOverlay,
  openClipboard,
  openOverlay,
} from "./panel";
import { INITIAL_CLIPBOARD_PANEL, type ContentModel } from "./state";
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
    OpenClipboard: () => openClipboard(model),
    Close: () => closeOverlay(model),
  });
}

export function updateFromClipboard(model: ContentModel, own: ClipboardMsg): Step {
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
          panel: model.panel.kind === "clipboard" ? INITIAL_CLIPBOARD_PANEL : model.panel,
        },
        [{ kind: "clips:clear" }],
      ),
    StartOcr: () => openOverlay(model),
    Close: () => closeClipboard(model),
    ChangeSearch: ({ query }) => setClipboardSearch(model, query),
    ClearSearch: () => clearClipboardSearch(model),
    ToggleSelect: ({ id }) => toggleClipboardSelect(model, id),
    ClearSelection: () => clearClipboardSelection(model),
    SetClipCursor: ({ id }) => setClipCursor(model, id),
    TogglePreview: ({ id }) => toggleClipboardPreview(model, id),
    ClosePreview: () => closeClipboardPreview(model),
    CopyClip: ({ item }) => startCopyClip(model, item),
    CopySelectedClips: () => startCopySelectedClips(model),
    Zoom: ({ src }) => zoomClipboardThumbnail(model, src),
    CloseZoom: () => closeClipboardZoom(model),
  });
}

export function updateFromToast(model: ContentModel, own: ToastMsg): Step {
  return matchKind(own, {
    CancelJob: ({ id }) => (isJobId(id) ? handleCancelJob(model, id) : noCmd(model)),
    ClickOk: ({ id }) => clickOkToast(model, id),
  });
}
