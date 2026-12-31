type CopyListener = (e: ClipboardEvent) => void;

export interface ClipboardPage {
  readonly navigator: {
    readonly clipboard: { readonly writeText: (text: string) => Promise<void> };
  };
  readonly window: {
    readonly addEventListener: (type: "copy", listener: CopyListener, capture: boolean) => void;
    readonly removeEventListener: (type: "copy", listener: CopyListener, capture: boolean) => void;
  };
  readonly document: { readonly execCopy: () => boolean };
}

function legacyCopy({ window, document }: ClipboardPage, text: string): boolean {
  let copied = false;
  const onCopy: CopyListener = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.clipboardData?.setData("text/plain", text);
    copied = true;
  };
  window.addEventListener("copy", onCopy, true);
  try {
    return document.execCopy() && copied;
  } finally {
    window.removeEventListener("copy", onCopy, true);
  }
}

/**
 * navigator.clipboard is missing on plain-HTTP pages and rejects without focus; execCommand works
 * in both. `copyFallback` is for when both fail.
 */
export async function copyText(
  page: ClipboardPage,
  text: string,
  copyFallback: (text: string) => Promise<boolean>,
): Promise<boolean> {
  try {
    await page.navigator.clipboard.writeText(text);
    return true;
  } catch {
    if (legacyCopy(page, text)) {
      return true;
    }
    try {
      return await copyFallback(text);
    } catch {
      return false;
    }
  }
}
