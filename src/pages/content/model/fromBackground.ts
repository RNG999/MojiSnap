import type { BackgroundToContentMsg } from "../../../entities/messaging";
import { matchKind, type Transition } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import { handleOcrCaptured, handleOcrProgress } from "./ocr";
import { closeOverlay, toggleClipboard, toggleOverlay } from "./panel";
import type { ContentModel } from "./state";

export function updateFromBackground(
  model: ContentModel,
  own: BackgroundToContentMsg,
): Transition<ContentModel, ContentCmd> {
  return matchKind(own, {
    "ocr:toggle": () => toggleOverlay(model),
    "ocr:close": () => closeOverlay(model),
    "clipboard:toggle": () => toggleClipboard(model),
    "ocr:captured": ({ jobId }) => handleOcrCaptured(model, jobId),
    "ocr:progress": ({ jobId, status, progress }) =>
      handleOcrProgress(model, jobId, status, progress),
  });
}
