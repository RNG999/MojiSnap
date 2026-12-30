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

/**
 * Copies from the page itself, trying two ways before `copyFallback`:
 *
 * 1. `navigator.clipboard.writeText`, the current API. It does not exist on a page served over
 *    plain HTTP, and it rejects ("Document is not focused") when the page has no focus.
 * 2. `document.execCommand("copy")`, deprecated but working in both of those cases. It comes
 *    second so that the copy survives the day browsers drop it.
 *
 * Measured in Chromium 159 from a content script with the clipboardWrite permission. No case was
 * found where both fail; `copyFallback` is for that case, and the caller supplies it because only
 * the caller knows another context to ask.
 */
export async function copyText(
  text: string,
  copyFallback: (text: string) => Promise<boolean>,
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (legacyCopy(text)) {
      return true;
    }
    try {
      return await copyFallback(text);
    } catch {
      return false;
    }
  }
}
