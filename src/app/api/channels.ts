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
): Promise<ContentToBgResponses[M["type"]]> {
  return runtimeSend<M, ContentToBgResponses[M["type"]]>(msg);
}

export function sendToOffscreen<M extends BgToOffscreenMsg>(
  msg: M,
): Promise<BgToOffscreenResponses[M["type"]]> {
  return runtimeSend<M, BgToOffscreenResponses[M["type"]]>(msg);
}

export function sendOffscreenToBg<M extends OffscreenToBgMsg>(
  msg: M,
): Promise<OffscreenToBgResponses[M["type"]]> {
  return runtimeSend<M, OffscreenToBgResponses[M["type"]]>(msg);
}
