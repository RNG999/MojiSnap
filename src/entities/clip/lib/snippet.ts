export interface SnippetParts {
  readonly head: string;
  readonly tail: string;
  readonly truncated: boolean;
}

export function formatSnippetParts(text: string): SnippetParts {
  const flat = text.replace(/\s+/gu, " ").trim();
  const chars = Array.from(flat);
  if (chars.length <= 26) {
    return { head: flat, tail: "", truncated: false };
  }
  return {
    head: chars.slice(0, 13).join(""),
    tail: chars.slice(-10).join(""),
    truncated: true,
  };
}
