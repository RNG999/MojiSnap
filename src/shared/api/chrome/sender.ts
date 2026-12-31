export function isExtensionContextValid(): boolean {
  try {
    return Boolean(chrome.runtime.id);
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
