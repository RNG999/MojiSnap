import type {
  BgToOffscreenMsg,
  BgToOffscreenResponses,
  ContentToBgMsg,
  ContentToBgResponses,
  OffscreenToBgMsg,
  OffscreenToBgResponses,
} from "../model/messages";

function runtimeSend<Req, Res>(msg: Req): Promise<Res> {
  return chrome.runtime.sendMessage<Req, Res>(msg);
}

export function sendToBackground<M extends ContentToBgMsg>(
  msg: M,
): Promise<ContentToBgResponses[M["kind"]]> {
  return runtimeSend<M, ContentToBgResponses[M["kind"]]>(msg);
}

export function sendToOffscreen<M extends BgToOffscreenMsg>(
  msg: M,
): Promise<BgToOffscreenResponses[M["kind"]]> {
  return runtimeSend<M, BgToOffscreenResponses[M["kind"]]>(msg);
}

export function sendOffscreenToBg<M extends OffscreenToBgMsg>(
  msg: M,
): Promise<OffscreenToBgResponses[M["kind"]]> {
  return runtimeSend<M, OffscreenToBgResponses[M["kind"]]>(msg);
}
