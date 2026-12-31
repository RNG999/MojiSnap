import { COPY_SEP_STORAGE_KEY } from "../../../shared/config";
import { asJobId, matchKind, withCmds, type Transition } from "../../../shared/model";
import type { ClipboardMsg } from "../../../widgets/clipboard/index.model";
import type { OverlayMsg } from "../../../widgets/overlay/index.model";
import type { ToastMsg } from "../../../widgets/toast/index.model";
import {
  batchCopyClipboard,
  clearClipboardSearch,
  clearClipboardSelection,
  closeClipboardPreview,
  closeClipboardZoom,
  copyClipboardOne,
  focusClipboardItem,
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
import { changeDir, closeClipboard, closeOverlay, openClipboard, openOverlay } from "./panel";
import { INITIAL_CLIPBOARD_PANEL, type ContentModel } from "./state";
import { clickOkToast } from "./toast";

type Step = Transition<ContentModel, ContentCmd>;

export function updateFromOverlay(model: ContentModel, own: OverlayMsg): Step {
  return matchKind(own, {
    ChangeDir: ({ dir }) => changeDir(model, dir),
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
        { kind: "WriteLocalStorage", items: { [COPY_SEP_STORAGE_KEY]: copySepId } },
      ]),
    CancelJob: ({ jobId }) => handleCancelJob(model, jobId),
    DeleteItem: ({ id }) => startDeleteClip(model, id),
    ClearAll: () =>
      withCmds(
        {
          ...model,
          clips: [],
          panel: model.panel.kind === "clipboard" ? INITIAL_CLIPBOARD_PANEL : model.panel,
        },
        [{ kind: "SendRuntimeMessage", message: { kind: "clips:clear" } }],
      ),
    StartOcr: () => openOverlay(model),
    Close: () => closeClipboard(model),
    ChangeSearch: ({ query }) => setClipboardSearch(model, query),
    ClearSearch: () => clearClipboardSearch(model),
    ToggleSelect: ({ id }) => toggleClipboardSelect(model, id),
    ClearSelection: () => clearClipboardSelection(model),
    FocusItem: ({ id }) => focusClipboardItem(model, id),
    TogglePreview: ({ id }) => toggleClipboardPreview(model, id),
    ClosePreview: () => closeClipboardPreview(model),
    CopyOne: ({ item }) => copyClipboardOne(model, item),
    BatchCopy: () => batchCopyClipboard(model),
    Zoom: ({ src }) => zoomClipboardThumbnail(model, src),
    CloseZoom: () => closeClipboardZoom(model),
  });
}

export function updateFromToast(model: ContentModel, own: ToastMsg): Step {
  return matchKind(own, {
    Cancel: ({ id }) => handleCancelJob(model, asJobId(id)),
    ClickOk: ({ id }) => clickOkToast(model, id),
  });
}
