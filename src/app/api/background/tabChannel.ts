import { err, type OpOf } from "../../../shared/model";
import {
  backgroundToContent,
  parseResponse,
  type BackgroundToContentRequest,
  type BackgroundToContentSignature,
} from "../../../entities/messaging";
import { settle } from "../../../shared/api";
import { sendFailure } from "../channels";

export interface TabMessaging {
  readonly chrome: {
    readonly tabs: {
      readonly sendMessage: (
        tabId: number,
        message: BackgroundToContentRequest,
      ) => Promise<unknown>;
    };
  };
}

type MsgToTab = OpOf<BackgroundToContentSignature> & { readonly tabId: number };

export function askTab<K extends keyof BackgroundToContentSignature>(
  msg: MsgToTab & { readonly kind: K },
  { chrome }: TabMessaging,
) {
  return settle(() =>
    chrome.tabs
      .sendMessage(msg.tabId, msg)
      .then((raw) =>
        parseResponse<BackgroundToContentSignature, K>(backgroundToContent, msg.kind, raw),
      ),
  ).then((sent) => (sent.ok ? sent : err(sendFailure(sent.error))));
}

export function tellTab(msg: MsgToTab, { chrome }: TabMessaging): undefined {
  void chrome.tabs.sendMessage(msg.tabId, msg).catch(() => {});
}
