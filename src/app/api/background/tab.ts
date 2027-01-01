import { fromUndefined, just, nothing, type Maybe, type OutcomeOf } from "../../../shared/model";
import type { TabTarget } from "../../model/background/signature";
import {
  parseResponse,
  backgroundToContent,
  type BackgroundToContentMsg,
  type BackgroundToContentSignature,
} from "../../../entities/messaging";

export interface TabMessaging {
  readonly chrome: {
    readonly tabs: {
      readonly sendMessage: (tabId: number, message: BackgroundToContentMsg) => Promise<unknown>;
    };
  };
}

export interface TabQuery {
  readonly chrome: {
    readonly tabs: {
      readonly query: (queryInfo: {
        readonly active: true;
        readonly currentWindow: true;
      }) => Promise<readonly Pick<chrome.tabs.Tab, "id" | "url">[]>;
    };
  };
}

export async function sendToTab<K extends BackgroundToContentMsg["kind"]>(
  { chrome }: TabMessaging,
  tabId: number,
  msg: Extract<BackgroundToContentMsg, { readonly kind: K }>,
): Promise<Maybe<OutcomeOf<BackgroundToContentSignature, K>>> {
  const raw = await chrome.tabs.sendMessage(tabId, msg);
  return parseResponse(backgroundToContent, msg.kind, raw);
}

export async function readActiveTab({ chrome }: TabQuery): Promise<Maybe<TabTarget>> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.id ? just({ id: tab.id, url: fromUndefined(tab.url) }) : nothing();
  } catch {
    return nothing();
  }
}
