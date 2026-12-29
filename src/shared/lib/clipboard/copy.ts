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
        { readonly type: "clipboard:write"; readonly text: string },
        { readonly ok?: boolean } | undefined
      >({
        type: "clipboard:write",
        text,
      });
      return Boolean(res?.ok);
    } catch {
      return false;
    }
  }
}
