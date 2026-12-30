/** A guard for one literal, e.g. the `target` a message is addressed to. */
export function isLiteral<const T extends string>(expected: T): (value: unknown) => value is T {
  return (value): value is T => value === expected;
}
