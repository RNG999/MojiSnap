export function isContextInvalidatedError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return message.includes("Extension context invalidated");
}
