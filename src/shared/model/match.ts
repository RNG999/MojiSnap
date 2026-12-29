import type { Kinded } from "./effect";

export function matchBy<Tag extends string, U extends { readonly [P in Tag]: string }, R>(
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
