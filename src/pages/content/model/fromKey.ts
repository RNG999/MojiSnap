import { matchKind, type Transition } from "../../../shared/model";
import {
  activateFocusedClip,
  batchCopyClipboard,
  blurClipboardSearch,
  clearClipboardSearch,
  closeClipboardPreview,
  closeClipboardZoom,
  confirmClipboardSearch,
  focusClipboardSearch,
  moveClipboardFocus,
} from "./clipboard";
import type { ContentCmd } from "./cmd";
import type { KeyMsg } from "./msg";
import { handleCancelLatestActiveJob } from "./ocr";
import { toggleOverlayPanel } from "./overlay";
import { changeDir, closeClipboard, closeOverlay, openClipboard, openOverlay } from "./panel";
import type { ContentModel } from "./state";

export function updateFromKey(
  model: ContentModel,
  own: KeyMsg,
): Transition<ContentModel, ContentCmd> {
  return matchKind(own, {
    CloseOverlay: () => closeOverlay(model),
    OverlayTogglePanel: () => toggleOverlayPanel(model),
    ChangeDir: ({ dir }) => changeDir(model, dir),
    OpenClipboard: () => openClipboard(model),
    OpenOverlay: () => openOverlay(model),
    CloseClipboard: () => closeClipboard(model),
    ClipboardClearSearch: () => clearClipboardSearch(model),
    ClipboardBlurSearch: () => blurClipboardSearch(model),
    ClipboardFocusSearch: () => focusClipboardSearch(model),
    ClipboardConfirmSearch: () => confirmClipboardSearch(model),
    ClipboardMoveFocus: ({ delta }) => moveClipboardFocus(model, delta),
    ClipboardActivateFocused: ({ mode }) => activateFocusedClip(model, mode),
    ClipboardBatchCopy: () => batchCopyClipboard(model),
    ClipboardClosePreview: () => closeClipboardPreview(model),
    ClipboardCloseZoom: () => closeClipboardZoom(model),
    CancelLatestActiveJob: () => handleCancelLatestActiveJob(model),
  });
}
