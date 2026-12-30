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
 * navigator.clipboard is missing on plain-HTTP pages and rejects without focus; execCommand works
 * in both. `copyFallback` is for when both fail.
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
