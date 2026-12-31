import { fromUndefined, just, nothing, type Maybe } from "../../../shared/model";
import type { TabTarget } from "../../model/background/ops";
import {
  parseBgToContentResponse,
  type BgToContentMsg,
  type BgToContentResponses,
} from "../../../entities/messaging";

export interface TabMessaging {
  readonly chrome: {
    readonly tabs: {
      readonly sendMessage: (tabId: number, message: BgToContentMsg) => Promise<unknown>;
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

export async function sendToTab<K extends BgToContentMsg["kind"]>(
  { chrome }: TabMessaging,
  tabId: number,
  msg: Extract<BgToContentMsg, { readonly kind: K }>,
): Promise<Maybe<BgToContentResponses[K]>> {
  const raw = await chrome.tabs.sendMessage(tabId, msg);
  return parseBgToContentResponse(msg.kind, raw);
}

export async function readActiveTab({ chrome }: TabQuery): Promise<Maybe<TabTarget>> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.id ? just({ id: tab.id, url: fromUndefined(tab.url) }) : nothing();
  } catch {
    return nothing();
  }
}
