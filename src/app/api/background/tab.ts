import { toMaybe, just, nothing, type Maybe } from "../../../shared/model";
import type { TabTarget } from "../../model/background/signature";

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

export async function readActiveTab({ chrome }: TabQuery): Promise<Maybe<TabTarget>> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab?.id ? just({ id: tab.id, url: toMaybe(tab.url) }) : nothing();
  } catch {
    return nothing();
  }
}
