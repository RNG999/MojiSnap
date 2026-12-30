import { just, Maybe, maybe, nothing } from "../../../shared/model";
import {
  parseBgToContentResponse,
  type BgToContentMsg,
  type BgToContentResponses,
} from "../../model/messages";

let activeOverlayTabId: Maybe<number> = nothing();

export async function sendToTab<K extends BgToContentMsg["kind"]>(
  tabId: number,
  msg: Extract<BgToContentMsg, { readonly kind: K }>,
): Promise<Maybe<BgToContentResponses[K]>> {
  const raw = await chrome.tabs.sendMessage<BgToContentMsg, unknown>(tabId, msg);
  return parseBgToContentResponse(msg.kind, raw);
}

function isInjectableUrl(url: string): boolean {
  return /^(https?|file):/iu.test(url);
}

async function ensureContentScript(tab: chrome.tabs.Tab): Promise<boolean> {
  if (!tab.id) {
    return false;
  }
  if (tab.url && !isInjectableUrl(tab.url)) {
    return false;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });
    return true;
  } catch {
    return false;
  }
}

export function clearActiveOverlayTab(tabId: number): void {
  if (Maybe.contains(activeOverlayTabId, tabId)) {
    activeOverlayTabId = nothing();
  }
}

export async function triggerOcrOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!(await ensureContentScript(tab)) || !tab.id) {
    return;
  }

  maybe(
    undefined,
    (prevId) => {
      if (prevId !== tab.id) {
        void sendToTab(prevId, { kind: "ocr:close" }).catch(() => {});
        activeOverlayTabId = nothing();
      }
    },
    activeOverlayTabId,
  );

  try {
    const res = await sendToTab(tab.id, { kind: "ocr:toggle" });
    activeOverlayTabId = maybe(false, ({ open }) => open, res) ? just(tab.id) : nothing();
  } catch {
    // 保護ページ等ではスキップ
  }
}

export async function toggleClipboardOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!(await ensureContentScript(tab)) || !tab.id) {
    return;
  }
  try {
    await sendToTab(tab.id, { kind: "clipboard:toggle" });
  } catch {
    // 保護ページ等ではスキップ
  }
}
