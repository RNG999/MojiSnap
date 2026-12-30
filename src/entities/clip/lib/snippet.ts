export type SnippetParts =
  | { readonly kind: "full"; readonly text: string }
  | { readonly kind: "truncated"; readonly head: string; readonly tail: string };

export function formatSnippetParts(text: string): SnippetParts {
  const flat = text.replace(/\s+/gu, " ").trim();
  const chars = Array.from(flat);
  if (chars.length <= 26) {
    return { kind: "full", text: flat };
  }
  return {
    kind: "truncated",
    head: chars.slice(0, 13).join(""),
    tail: chars.slice(-10).join(""),
  };
}
