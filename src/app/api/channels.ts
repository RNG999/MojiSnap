import type { Maybe } from "../../shared/model";
import {
  parseBgToOffscreenResponse,
  parseContentToBgResponse,
  parseOffscreenToBgResponse,
  type BgToOffscreenMsg,
  type BgToOffscreenResponses,
  type ContentToBgMsg,
  type ContentToBgResponses,
  type OffscreenToBgMsg,
  type OffscreenToBgResponses,
} from "../model/messages";

/** Every sender returns nothing() when the answer is missing or is not the response of its kind. */
export function sendToBackground<K extends ContentToBgMsg["kind"]>(
  msg: Extract<ContentToBgMsg, { readonly kind: K }>,
): Promise<Maybe<ContentToBgResponses[K]>> {
  return chrome.runtime
    .sendMessage<ContentToBgMsg, unknown>(msg)
    .then((raw) => parseContentToBgResponse(msg.kind, raw));
}

export function sendToOffscreen<K extends BgToOffscreenMsg["kind"]>(
  msg: Extract<BgToOffscreenMsg, { readonly kind: K }>,
): Promise<Maybe<BgToOffscreenResponses[K]>> {
  return chrome.runtime
    .sendMessage<BgToOffscreenMsg, unknown>(msg)
    .then((raw) => parseBgToOffscreenResponse(msg.kind, raw));
}

export function sendOffscreenToBg<K extends OffscreenToBgMsg["kind"]>(
  msg: Extract<OffscreenToBgMsg, { readonly kind: K }>,
): Promise<Maybe<OffscreenToBgResponses[K]>> {
  return chrome.runtime
    .sendMessage<OffscreenToBgMsg, unknown>(msg)
    .then((raw) => parseOffscreenToBgResponse(msg.kind, raw));
}
