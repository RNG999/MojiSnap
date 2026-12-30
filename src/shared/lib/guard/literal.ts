export function isLiteral<const T extends string>(expected: T): (value: unknown) => value is T {
  return (value): value is T => value === expected;
}
