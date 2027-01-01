import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkInferredOperations } from "./inferred.mjs";

const CORE = parseModule(
  "src/shared/model/effect.ts",
  `export interface Kinded { readonly kind: string }
   export type OutcomesOf<Op extends Kinded> = { readonly [K in Op["kind"]]: unknown };
   export type Effect<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A> = { readonly op: Op; readonly outcomes: Outcomes; readonly a: A };
   export type Wire<E extends Kinded, AE extends OutcomesOf<E>> = { readonly e: E; readonly ae: AE };
   export type WireMap<E extends Kinded, AE extends OutcomesOf<E>> = { readonly [K in E["kind"]]: AE[K] };
   export declare function perform<Op extends Kinded, Outcomes extends OutcomesOf<Op>, O extends Op>(op: O): Effect<Op, Outcomes, 1>;
   export declare function createWire<E extends Kinded, AE extends OutcomesOf<E>>(handlers: WireMap<E, AE>): Wire<E, AE>;
   export declare function flatMap<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A, B>(fa: Effect<Op, Outcomes, A>, f: (a: A) => Effect<Op, Outcomes, B>): Effect<Op, Outcomes, B>;
   export declare function pure<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A>(value: A): Effect<Op, Outcomes, A>;
   export declare function subst<E extends Kinded, AE extends OutcomesOf<E>, A>(wire: Wire<E, AE>, program: Effect<E, AE, A>): A;
   export const relay = <Cmd extends Kinded, Op extends Cmd, Outcomes extends OutcomesOf<Op>>(programs: { readonly [K in Cmd["kind"]]: Effect<Op, Outcomes, 1> }) => programs;
   export declare function gen<A>(body: () => A): A;`,
);
const inferred = (code) =>
  checkInferredOperations([
    CORE,
    parseModule(
      "src/entities/x/model/use.ts",
      `import * as core from "../../../shared/model/effect"; import { createWire, flatMap, gen, perform, pure, relay, subst } from "../../../shared/model/effect"; ${code}`,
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
    expect(inferred('perform<Step, Done, Step>({ kind: "Go" });')).toEqual([]);
    expect(inferred("createWire<Step, Done>({ Go: () => 1 });")).toEqual([]);
    expect(inferred("relay<Step, Step, Done>({ Go: 1 });")).toEqual([]);
  });

  it("accepts inference from values that already carry their operation types", () => {
    expect(
      inferred(
        'const first = perform<Step, Done, Step>({ kind: "Go" }); flatMap(first, () => pure(1));',
      ),
    ).toEqual([]);
    expect(inferred("declare const wire: unknown; subst(wire, pure(1));")).toEqual([]);
    expect(inferred("gen(() => 1);")).toEqual([]);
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
