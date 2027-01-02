import type { TextSpan } from "./search";

function countCommonStart(a: readonly string[], b: readonly string[]): number {
  const firstDifferent = b.findIndex((ch, index) => a[index] !== ch);
  return firstDifferent === -1 ? b.length : firstDifferent;
}

/**
 * Where `after` differs from `before`: what lies between the start and the end they share.
 * Empty when nothing was put in (the texts are equal, or text was only taken out), and when
 * the texts share neither start nor end: marking all of a text tells nothing about it.
 */
export function findChangedSpan(before: string, after: string): readonly TextSpan[] {
  const a = Array.from(before);
  const b = Array.from(after);
  const sharedStart = countCommonStart(a, b);
  const sharedEnd = countCommonStart(
    a.slice(sharedStart).toReversed(),
    b.slice(sharedStart).toReversed(),
  );
  const start = b.slice(0, sharedStart).join("").length;
  const end = after.length - b.slice(b.length - sharedEnd).join("").length;
  const isWhole = start === 0 && end === after.length;
  return start < end && !isWhole ? [{ start, end }] : [];
}
