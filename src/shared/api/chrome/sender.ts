import type { OffscreenSender, OwnSender } from "../../model";

interface Runtime {
  readonly id: string;
}

type Sender = chrome.runtime.MessageSender;

export function isExtensionContextValid(runtime: Runtime): boolean {
  try {
    return Boolean(runtime.id);
  } catch {
    return false;
  }
}

export function isOwnSender(sender: Sender, runtime: Runtime): sender is Sender & OwnSender {
  return isExtensionContextValid(runtime) && sender.id === runtime.id;
}

export function isOffscreenSender(
  sender: Sender,
  runtime: Runtime & { readonly getURL: (path: string) => string },
): sender is Sender & OffscreenSender {
  return isOwnSender(sender, runtime) && sender.url === runtime.getURL("offscreen.html");
}
