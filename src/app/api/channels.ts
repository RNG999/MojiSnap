import type { RuntimeMessaging } from "../../shared/api";
import type { Maybe } from "../../shared/model";
import {
  parseBackgroundToOffscreenResponse,
  parseContentToBackgroundResponse,
  parseOffscreenToBackgroundResponse,
  type BackgroundToOffscreenMsg,
  type BackgroundToOffscreenResponses,
  type ContentToBackgroundMsg,
  type ContentToBackgroundResponses,
  type OffscreenToBackgroundMsg,
  type OffscreenToBackgroundResponses,
} from "../../entities/messaging";

/** Every sender returns nothing() when the answer is missing or is not the response of its kind. */
export function sendToBackground<K extends ContentToBackgroundMsg["kind"]>(
  chrome: RuntimeMessaging<ContentToBackgroundMsg>,
  msg: Extract<ContentToBackgroundMsg, { readonly kind: K }>,
): Promise<Maybe<ContentToBackgroundResponses[K]>> {
  return chrome.runtime
    .sendMessage(msg)
    .then((raw) => parseContentToBackgroundResponse(msg.kind, raw));
}

export function sendToOffscreen<K extends BackgroundToOffscreenMsg["kind"]>(
  chrome: RuntimeMessaging<BackgroundToOffscreenMsg>,
  msg: Extract<BackgroundToOffscreenMsg, { readonly kind: K }>,
): Promise<Maybe<BackgroundToOffscreenResponses[K]>> {
  return chrome.runtime
    .sendMessage(msg)
    .then((raw) => parseBackgroundToOffscreenResponse(msg.kind, raw));
}

export function sendOffscreenToBackground<K extends OffscreenToBackgroundMsg["kind"]>(
  chrome: RuntimeMessaging<OffscreenToBackgroundMsg>,
  msg: Extract<OffscreenToBackgroundMsg, { readonly kind: K }>,
): Promise<Maybe<OffscreenToBackgroundResponses[K]>> {
  return chrome.runtime
    .sendMessage(msg)
    .then((raw) => parseOffscreenToBackgroundResponse(msg.kind, raw));
}
