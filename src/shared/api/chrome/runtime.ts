export function isExtensionContextValid(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

export function isOwnExtensionSender(sender: chrome.runtime.MessageSender): boolean {
  return isExtensionContextValid() && sender.id === chrome.runtime.id;
}

export function isOffscreenSender(sender: chrome.runtime.MessageSender): boolean {
  return isOwnExtensionSender(sender) && sender.url === chrome.runtime.getURL("offscreen.html");
}

export function safeSendRuntimeMessage<Msg>(msg: Msg): void {
  if (!isExtensionContextValid()) {
    return;
  }
  try {
    void chrome.runtime.sendMessage<Msg, unknown>(msg).catch(() => {});
  } catch {
    // 拡張機能の更新・リロードでコンテキストが無効化された場合は無視
  }
}
