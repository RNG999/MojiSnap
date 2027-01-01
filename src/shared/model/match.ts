import type { Kinded } from "./effect";

function matchBy<Tag extends string, U extends { readonly [P in Tag]: string }, R>(
  tag: Tag,
  value: U,
  handlers: {
    readonly [K in U[Tag]]: (variant: Extract<U, { readonly [P in Tag]: K }>) => R;
  },
): R {
  const key = value[tag] as U[Tag];
  const fn = handlers[key] as (variant: U) => R;
  return fn(value);
}

export function matchKind<U extends Kinded, R>(
  value: U,
  handlers: { readonly [K in U["kind"]]: (variant: Extract<U, { readonly kind: K }>) => R },
): R {
  return matchBy("kind", value, handlers);
}

/**
 * As matchKind, with a result whose type depends on the kind: `Results` gives it for each. This
 * is the induction principle of a coproduct, and matchKind its recursor (HoTT book, section 1.7).
 */
export function matchKindTo<
  U extends Kinded,
  Results extends { readonly [K in U["kind"]]: unknown },
>(
  value: U,
  handlers: {
    readonly [K in U["kind"]]: (variant: Extract<U, { readonly kind: K }>) => Results[K];
  },
): Results[U["kind"]] {
  const fn = handlers[value.kind as U["kind"]] as (variant: U) => Results[U["kind"]];
  return fn(value);
}
