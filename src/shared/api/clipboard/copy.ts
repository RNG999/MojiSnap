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
 * Copies from the page itself; where the page forbids both ways (no focus, no permission), asks
 * `copyElsewhere` to do it, which the caller supplies because only it knows another page to ask.
 */
export async function copyText(
  text: string,
  copyElsewhere: (text: string) => Promise<boolean>,
): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (legacyCopy(text)) {
      return true;
    }
    try {
      return await copyElsewhere(text);
    } catch {
      return false;
    }
  }
}
