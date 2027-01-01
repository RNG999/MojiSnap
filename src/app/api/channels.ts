import type { RuntimeMessaging } from "../../shared/api";
import type { Maybe, OutcomeOf } from "../../shared/model";
import {
  parseResponse,
  backgroundToOffscreen,
  contentToBackground,
  offscreenToBackground,
  type BackgroundToOffscreenMsg,
  type BackgroundToOffscreenSignature,
  type ContentToBackgroundMsg,
  type ContentToBackgroundSignature,
  type OffscreenToBackgroundMsg,
  type OffscreenToBackgroundSignature,
} from "../../entities/messaging";

/** Every sender returns nothing() when the answer is missing or is not the response of its kind. */
export function sendToBackground<K extends ContentToBackgroundMsg["kind"]>(
  chrome: RuntimeMessaging<ContentToBackgroundMsg>,
  msg: Extract<ContentToBackgroundMsg, { readonly kind: K }>,
): Promise<Maybe<OutcomeOf<ContentToBackgroundSignature, K>>> {
  return chrome.runtime
    .sendMessage(msg)
    .then((raw) => parseResponse(contentToBackground, msg.kind, raw));
}

export function sendToOffscreen<K extends BackgroundToOffscreenMsg["kind"]>(
  chrome: RuntimeMessaging<BackgroundToOffscreenMsg>,
  msg: Extract<BackgroundToOffscreenMsg, { readonly kind: K }>,
): Promise<Maybe<OutcomeOf<BackgroundToOffscreenSignature, K>>> {
  return chrome.runtime
    .sendMessage(msg)
    .then((raw) => parseResponse(backgroundToOffscreen, msg.kind, raw));
}

export function sendOffscreenToBackground<K extends OffscreenToBackgroundMsg["kind"]>(
  chrome: RuntimeMessaging<OffscreenToBackgroundMsg>,
  msg: Extract<OffscreenToBackgroundMsg, { readonly kind: K }>,
): Promise<Maybe<OutcomeOf<OffscreenToBackgroundSignature, K>>> {
  return chrome.runtime
    .sendMessage(msg)
    .then((raw) => parseResponse(offscreenToBackground, msg.kind, raw));
}
