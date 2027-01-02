export interface IdSource {
  readonly crypto: { readonly randomUUID: () => `${string}-${string}` };
  readonly Date: { readonly now: () => number };
  readonly Math: { readonly random: () => number };
}

/** crypto.randomUUID is missing on plain-HTTP pages, where calling it throws. */
export function createId({ crypto, Date, Math }: IdSource): `${string}-${string}` {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}
