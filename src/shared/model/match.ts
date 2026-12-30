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
 * matchKind for a message that is answered: each handler gets a `reply` that accepts only the
 * response of its own kind, as listed in `Responses`.
 */
export function matchKindWithReply<
  U extends Kinded,
  Responses extends { readonly [K in U["kind"]]: unknown },
  R,
>(
  value: U,
  reply: (response: Responses[U["kind"]]) => void,
  handlers: {
    readonly [K in U["kind"]]: (
      variant: Extract<U, { readonly kind: K }>,
      reply: (response: Responses[K]) => void,
    ) => R;
  },
): R {
  const fn = handlers[value.kind as U["kind"]] as (
    variant: U,
    reply: (response: Responses[U["kind"]]) => void,
  ) => R;
  return fn(value, reply);
}
