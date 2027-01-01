import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkInferredOperations } from "./inferred.mjs";

const CORE = parseModule(
  "src/shared/model/effect.ts",
  `export type SignatureOf<S> = { readonly [K in keyof S]: { readonly in: unknown; readonly out: unknown } };
   export type OpOf<S extends SignatureOf<S>, K extends keyof S> = S[K]["in"];
   export type Effect<S extends SignatureOf<S>, A> = { readonly s: S; readonly a: A };
   export type Wire<E extends SignatureOf<E>, F extends SignatureOf<F>> = { readonly e: E; readonly f: F };
   export type WireMap<E extends SignatureOf<E>, F extends SignatureOf<F>> = { readonly [K in keyof E]: Effect<F, 1> };
   export declare function perform<S extends SignatureOf<S>, K extends keyof S>(op: OpOf<S, K>): Effect<S, 1>;
   export declare function createWire<E extends SignatureOf<E>, F extends SignatureOf<F>>(handlers: WireMap<E, F>): Wire<E, F>;
   export declare function flatMap<S extends SignatureOf<S>, A, B>(fa: Effect<S, A>, f: (a: A) => Effect<S, B>): Effect<S, B>;
   export declare function pure<S extends SignatureOf<S>, A>(value: A): Effect<S, A>;
   export declare function subst<E extends SignatureOf<E>, F extends SignatureOf<F>, A>(wire: Wire<E, F>, program: Effect<E, A>): A;
   export const relay = <Own, S extends SignatureOf<S>>(programs: { readonly [K in keyof Own]: OpOf<S, never> }) => programs;
   export declare function run<S extends SignatureOf<S>, A>(program: Effect<S, A>, ...env: readonly [keyof S]): A;
   export declare function gen<A>(body: () => A): A;`,
);
const inferred = (code) =>
  checkInferredOperations([
    CORE,
    parseModule(
      "src/entities/x/model/use.ts",
      `import * as core from "../../../shared/model/effect"; import { createWire, flatMap, gen, perform, pure, relay, run, subst } from "../../../shared/model/effect"; ${code}`,
    ),
  ]);

describe("effect/inferred.mjs", () => {
  it("rejects a call that would take its operation types from a plain value", () => {
    expect(inferred('perform({ kind: "Go", done: () => {} });')[0]).toContain(
      "perform(…) takes its operation types by inference",
    );
    expect(inferred("createWire({ Go: () => 1 });")).toHaveLength(1);
    expect(inferred("relay({ Go: 1 });")).toHaveLength(1);
    expect(inferred('core.perform({ kind: "Go" });')).toHaveLength(1);
    expect(inferred('new perform({ kind: "Go" });')).toHaveLength(1);
  });

  it("accepts the same calls with their type arguments written out", () => {
    expect(inferred('perform<Steps, "Go">({ kind: "Go" });')).toEqual([]);
    expect(inferred("createWire<Steps, Steps>({ Go: () => 1 });")).toEqual([]);
    expect(inferred("relay<Own, Steps>({ Go: 1 });")).toEqual([]);
  });

  it("accepts inference from values that already carry their operation types", () => {
    expect(
      inferred(
        'const first = perform<Steps, "Go">({ kind: "Go" }); flatMap(first, () => pure(1));',
      ),
    ).toEqual([]);
    expect(inferred("declare const wire: unknown; subst(wire, pure(1));")).toEqual([]);
    expect(inferred("gen(() => 1);")).toEqual([]);
    expect(inferred('run(pure(1), "Go");')).toEqual([]);
  });

  it("rejects passing such a function around under another name", () => {
    expect(inferred("const send = perform;")[0]).toContain('"perform" is passed around');
    expect(inferred("[1].map(createWire);")).toHaveLength(1);
    expect(inferred("export const tools = { perform };")).toHaveLength(1);
  });

  it("leaves a same-named function without operation types alone", () => {
    expect(
      checkInferredOperations([
        parseModule(
          "src/shared/lib/act.ts",
          "export function perform<T>(value: T): T { return value; }\nperform(1);\nconst again = perform;",
        ),
      ]),
    ).toEqual([]);
  });
});
