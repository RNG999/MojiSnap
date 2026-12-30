import { isRecord } from "../../lib/guard";

function legacyCopy(text: string): boolean {
  let copied = false;
  const onCopy = (e: ClipboardEvent): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.clipboardData?.setData("text/plain", text);
    copied = true;
  };
  window.addEventListener("copy", onCopy, true);
  try {
    return document.execCommand("copy") && copied;
  } finally {
    window.removeEventListener("copy", onCopy, true);
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (legacyCopy(text)) {
      return true;
    }
    try {
      const res = await chrome.runtime.sendMessage<
        { readonly kind: "clipboard:write"; readonly text: string },
        unknown
      >({
        kind: "clipboard:write",
        text,
      });
      return isRecord(res) && res["ok"] === true;
    } catch {
      return false;
    }
  }
}
