import type { BgToContentMsg } from "../../model/messages";

let activeOverlayTabId: number | undefined;

function isInjectableUrl(url?: string): boolean {
  if (!url) {
    return false;
  }
  return /^(https?|file):/iu.test(url);
}

async function ensureContentScript(tab?: chrome.tabs.Tab): Promise<boolean> {
  if (!tab?.id) {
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

export function clearActiveOverlayTab(tabId?: number): void {
  if (tabId !== undefined && activeOverlayTabId === tabId) {
    activeOverlayTabId = undefined;
  }
}

export async function triggerOcrOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!(await ensureContentScript(tab)) || !tab.id) {
    return;
  }

  if (activeOverlayTabId !== undefined && activeOverlayTabId !== tab.id) {
    void chrome.tabs
      .sendMessage<BgToContentMsg>(activeOverlayTabId, { type: "ocr:close" })
      .catch(() => {});
    activeOverlayTabId = undefined;
  }

  try {
    const res = await chrome.tabs.sendMessage<BgToContentMsg, { open?: boolean } | undefined>(
      tab.id,
      { type: "ocr:toggle" },
    );
    activeOverlayTabId = res?.open ? tab.id : undefined;
  } catch {
    // 保護ページ等ではスキップ
  }
}

export async function toggleClipboardOnTab(tab: chrome.tabs.Tab): Promise<void> {
  if (!(await ensureContentScript(tab)) || !tab.id) {
    return;
  }
  try {
    await chrome.tabs.sendMessage<BgToContentMsg>(tab.id, { type: "clipboard:toggle" });
  } catch {
    // 保護ページ等ではスキップ
  }
}
