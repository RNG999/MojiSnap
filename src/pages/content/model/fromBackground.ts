import {
  type BackgroundToContentMsg,
  type BackgroundToContentResponses,
  type CallNo,
  type Received,
  withReply,
} from "../../../entities/messaging";
import { matchKind, type Transition } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import { handleOcrCaptured, handleOcrProgress } from "./ocr";
import { closeOverlay, toggleClipboard, toggleOverlay } from "./panel";
import type { ContentModel } from "./state";

type FromBackground = Received<BackgroundToContentMsg, BackgroundToContentResponses>;

export function updateFromBackground(
  model: ContentModel,
  own: FromBackground,
): Transition<ContentModel, ContentCmd> {
  const moved = matchKind<FromBackground, Transition<ContentModel, ContentCmd>>(own, {
    "ocr:toggle": () => toggleOverlay(model),
    "ocr:close": () => closeOverlay(model),
    "clipboard:toggle": () => toggleClipboard(model),
    "ocr:captured": ({ jobId }) => handleOcrCaptured(model, jobId),
    "ocr:progress": ({ jobId, status, progress }) =>
      handleOcrProgress(model, jobId, status, progress),
  });
  const confirmed = (callNo: CallNo<{ readonly ok: boolean }>) =>
    withReply(moved, callNo, { ok: true });
  return matchKind<FromBackground, Transition<ContentModel, ContentCmd>>(own, {
    "ocr:toggle": ({ callNo }) =>
      withReply(moved, callNo, { ok: true, open: moved[0].panel.kind === "overlay" }),
    "ocr:close": ({ callNo }) => confirmed(callNo),
    "clipboard:toggle": ({ callNo }) => confirmed(callNo),
    "ocr:captured": ({ callNo }) => confirmed(callNo),
    "ocr:progress": ({ callNo }) => confirmed(callNo),
  });
}
