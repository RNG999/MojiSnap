import { matchKind, type Transition } from "../../../shared/model";
import {
  activateFocusedClip,
  blurClipboardSearch,
  confirmClipboardSearch,
  focusClipboardSearch,
  moveClipFocus,
} from "./clipboard";
import type { ContentCmd } from "./cmd";
import type { KeyMsg } from "./msg";
import { handleCancelLatestActiveJob } from "./ocr";
import type { ContentModel } from "./state";

export function updateFromKey(
  model: ContentModel,
  own: KeyMsg,
): Transition<ContentModel, ContentCmd> {
  return matchKind(own, {
    BlurClipboardSearch: () => blurClipboardSearch(model),
    FocusClipboardSearch: () => focusClipboardSearch(model),
    ConfirmClipboardSearch: () => confirmClipboardSearch(model),
    MoveClipFocus: ({ delta }) => moveClipFocus(model, delta),
    ActivateFocusedClip: ({ mode }) => activateFocusedClip(model, mode),
    CancelLatestActiveJob: () => handleCancelLatestActiveJob(model),
  });
}
