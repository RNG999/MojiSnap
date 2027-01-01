import type { OpOf } from "../../../shared/model";
import {
  backgroundToContent,
  parseResponse,
  type BackgroundToContentMsg,
  type BackgroundToContentSignature,
} from "../../../entities/messaging";
import { settleWith } from "../../../shared/api";
import { sendFailure } from "../channels";

export interface TabMessaging {
  readonly chrome: {
    readonly tabs: {
      readonly sendMessage: (tabId: number, message: BackgroundToContentMsg) => Promise<unknown>;
    };
  };
}

type MsgToTab = OpOf<BackgroundToContentSignature> & { readonly tabId: number };

export function askTab<K extends keyof BackgroundToContentSignature>(
  msg: MsgToTab & { readonly kind: K },
  { chrome }: TabMessaging,
) {
  return settleWith(
    () =>
      chrome.tabs
        .sendMessage(msg.tabId, msg)
        .then((raw) =>
          parseResponse<BackgroundToContentSignature, K>(backgroundToContent, msg.kind, raw),
        ),
    sendFailure,
  );
}

export function tellTab(msg: MsgToTab, { chrome }: TabMessaging): undefined {
  void chrome.tabs.sendMessage(msg.tabId, msg).catch(() => {});
}
