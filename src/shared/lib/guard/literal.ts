export function isLiteral<const T extends string>(
  ...expected: readonly T[]
): (value: unknown) => value is T {
  return (value): value is T => expected.some((one) => one === value);
}
