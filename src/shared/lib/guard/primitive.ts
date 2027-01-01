/** Neither an object nor a function: only those are the same thing once `Object` has wrapped them. */
export function isPrimitive(value: unknown): boolean {
  return Object(value) !== value;
}
