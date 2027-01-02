import { matchKind, type Transition } from "../../../shared/model";
import {
  activateClipAtCursor,
  blurClipSearch,
  confirmClipSearch,
  focusClipSearch,
  moveClipCursor,
} from "./clipPanel";
import type { ContentCmd } from "./cmd";
import type { KeyMsg } from "./msg";
import { handleCancelLatestActiveJob } from "./ocr";
import type { ContentModel } from "./state";

export function updateFromKey(
  model: ContentModel,
  own: KeyMsg,
): Transition<ContentModel, ContentCmd> {
  return matchKind(own, {
    BlurClipSearch: () => blurClipSearch(model),
    FocusClipSearch: () => focusClipSearch(model),
    ConfirmClipSearch: () => confirmClipSearch(model),
    MoveClipCursor: ({ delta }) => moveClipCursor(model, delta),
    ActivateClipAtCursor: ({ mode }) => activateClipAtCursor(model, mode),
    CancelLatestActiveJob: () => handleCancelLatestActiveJob(model),
  });
}
