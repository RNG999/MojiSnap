export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 10) {
    return "たった今";
  }
  if (diffSec < 60) {
    return `${diffSec}秒前`;
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    return `${diffMin}分前`;
  }
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) {
    return `${diffHour}時間前`;
  }
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}日前`;
}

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
