type UnionToIntersection<U> = (U extends unknown ? (member: U) => void : never) extends (
  merged: infer I,
) => void
  ? I
  : never;

type NeedOf<Handler> = Handler extends (op: never, env: infer Env) => unknown
  ? unknown extends Env
    ? never
    : Env
  : never;

/**
 * The environment a set of handlers needs: the union of what each one asks for (as record types,
 * their intersection). A flat coeffect in the sense of Petricek, Orchard & Mycroft (ICFP 2014,
 * Example 16: implicit parameters), where requirements are sets of named, typed resources.
 */
export type NeedsOf<Handlers> = UnionToIntersection<
  { [K in keyof Handlers]: NeedOf<Handlers[K]> }[keyof Handlers]
>;
