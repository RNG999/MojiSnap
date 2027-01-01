export interface NeedsCopyDocument {
  readonly document: {
    readonly createElement: (tag: "textarea") => HTMLTextAreaElement;
    readonly body: { readonly append: (node: Node) => void };
    readonly execCommand: (command: "copy") => boolean;
  };
}

export function copyInOffscreen(text: string, { document }: NeedsCopyDocument): boolean {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.cssText = "position: fixed; left: -9999px; top: 0;";
  document.body.append(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textarea.remove();
  }
}
