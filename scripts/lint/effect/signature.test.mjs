import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkEffectSignatures } from "./signature.mjs";

const MODEL = "src/entities/x/model/a.ts";
const signatureErrors = (code) => checkEffectSignatures([parseModule(MODEL, code)]);

const through = (definition) =>
  checkEffectSignatures([
    parseModule(
      MODEL,
      'import type { Size } from "./b"; export type PingOp = { readonly kind: "Ping"; readonly size: Size };',
    ),
    parseModule("src/entities/x/model/b.ts", 'export * from "./c";'),
    parseModule("src/entities/x/model/c.ts", definition),
  ]);

const CORE = parseModule(
  "src/shared/model/effect.ts",
  `export interface Kinded { readonly kind: string }
   export type SignatureOf<S> = { readonly [K in keyof S]: { readonly in: unknown; readonly out: unknown } };
   export type LawfulSignature<S extends SignatureOf<S>> = S;
   export type Effect<S extends SignatureOf<S>, A> = { readonly s: S; readonly a: A };
   export function perform<S extends SignatureOf<S>, K extends keyof S>(op: S[K]): Effect<S, 1> { return op; }
   export const run = <S extends LawfulSignature<S>, A>(a: A) => a;
   export type Tagged<U extends Kinded> = U;`,
);
const USER = "src/entities/x/model/use.ts";
const usedAs = (code) =>
  checkEffectSignatures([
    CORE,
    parseModule(
      USER,
      `import { perform, run, type Effect, type Tagged } from "../../../shared/model/effect"; ${code}`,
    ),
  ]);
const BAD =
  "interface Instructions { readonly Go: { readonly in: { readonly done: () => void }; readonly out: number } }";
const REPLIES =
  "interface Replies { readonly Go: { readonly in: Record<never, never>; readonly out: Promise<number> } }";
const GOOD =
  "interface Steps { readonly Go: { readonly in: Record<never, never>; readonly out: number } }";
const TOLD = 'type Told = { readonly kind: "Go"; readonly done: () => void };';

describe("types given where a generic expects operations or outcomes", () => {
  it("are judged whatever they are named, in a type, a call and an arrow function's call", () => {
    for (const [code, name] of [
      [`${BAD} type P = Effect<Instructions, 1>;`, '"Instructions"'],
      [`${REPLIES} type P = Effect<Replies, 1>;`, '"Replies"'],
      [`${BAD} const p = perform<Instructions, "Go">(op);`, '"Instructions"'],
      [`${BAD} const r = run<Instructions, 1>(1);`, '"Instructions"'],
      [
        "type P = Effect<{ readonly Go: { readonly in: { readonly el: HTMLElement }; readonly out: 1 } }, 1>;",
        "type argument of Effect",
      ],
    ]) {
      const errors = usedAs(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0]).toContain(name);
    }
  });

  it("are not judged in the other positions, nor when they are the type parameters in scope", () => {
    expect(usedAs(`${GOOD} type P = Effect<Steps, () => void>;`)).toEqual([]);
    expect(usedAs(`${TOLD} type T = Tagged<Told>;`)).toEqual([]);
    expect(usedAs(`${GOOD} function lift<S extends Steps>(e: Effect<S, 1>) { return e; }`)).toEqual(
      [],
    );
    expect(usedAs(`${GOOD} type P = Effect<Steps, 1>;`)).toEqual([]);
  });
});

describe("effect/signature.mjs", () => {
  it("transitive fail-closed allowlist rejects Promise, DOM, WebSocket, and nested capability escapes", () => {
    const badPromise = parseModule(
      "src/entities/x/model/ops.ts",
      "export interface BadOutcomes { readonly Foo: Promise<string> }",
    );
    const badWebSocket = parseModule(
      "src/entities/x/model/ops2.ts",
      'export type BadOp = { readonly kind: "Send"; readonly sock: WebSocket };',
    );
    const nestedBadTypes = parseModule(
      "src/entities/x/model/types.ts",
      "export interface NestedBox { readonly canvas: HTMLCanvasElement; readonly onDone: () => void }",
    );
    const nestedOp = parseModule(
      "src/entities/x/model/ops3.ts",
      'import type { NestedBox } from "./types"; export type NestedOp = { readonly kind: "Use"; readonly box: NestedBox };',
    );
    const goodTypes = parseModule(
      "src/entities/x/model/ok-types.ts",
      "export interface OkBox { readonly x: number; readonly label: string }",
    );
    const badSignature = parseModule(
      "src/entities/x/model/signature.ts",
      "export interface BadSignature { readonly Go: { readonly in: { readonly done: () => void }; readonly out: undefined } }",
    );
    const good = parseModule(
      "src/entities/x/model/ok.ts",
      'import type { OkBox } from "./ok-types"; export type GoodOp = { readonly kind: "Echo"; readonly box: OkBox; readonly items: readonly string[] };',
    );
    expect(checkEffectSignatures([badPromise]).length).toBe(1);
    expect(checkEffectSignatures([badWebSocket]).length).toBe(1);
    expect(checkEffectSignatures([badSignature]).length).toBe(1);
    expect(checkEffectSignatures([nestedBadTypes, nestedOp]).length).toBe(2);
    expect(checkEffectSignatures([goodTypes, good])).toEqual([]);
  });

  it("rejects functions written as methods or constructors", () => {
    for (const code of [
      'export type PingOp = { readonly kind: "Ping"; run(): void };',
      'export type PingOp = { readonly kind: "Ping"; readonly make: new () => object };',
    ]) {
      expect(signatureErrors(code), code).toHaveLength(1);
    }
  });

  it("takes a name that a conditional type infers for one in scope", () => {
    const outOf = "type OutOf<T> = T extends { readonly out: infer Out } ? Out : never;";
    expect(
      signatureErrors(
        `${outOf} export type PingOp = { readonly kind: "Ping"; readonly n: OutOf<1> };`,
      ),
    ).toEqual([]);
    expect(
      usedAs(
        "type P = Effect<{ readonly Go: { readonly in: 1; readonly out: 1 extends infer Out ? Out : never } }, 1>;",
      ),
    ).toEqual([]);
  });

  it("follows what an interface extends", () => {
    const base = "interface Base { readonly run: () => void }";
    const errors = signatureErrors(
      `${base} export interface PingOp extends Base { readonly kind: "Ping" }`,
    );
    expect(errors).toHaveLength(1);
    expect(signatureErrors("export interface PingOp extends Element {}")).toHaveLength(1);
  });

  it("finds a type behind export *, and judges what it is made of", () => {
    expect(through("export interface Size { readonly width: number }")).toEqual([]);
    const escaped = through("export interface Size { readonly el: HTMLElement }");
    expect(escaped).toHaveLength(1);
    expect(escaped[0]).toContain("HTMLElement");
  });

  it("stops on a type that two modules only re-export to each other", () => {
    const errors = checkEffectSignatures([
      parseModule(
        MODEL,
        'import type { Lost } from "./b"; export type PingOp = { readonly kind: "Ping"; readonly lost: Lost };',
      ),
      parseModule("src/entities/x/model/b.ts", 'export type { Lost } from "./c";'),
      parseModule("src/entities/x/model/c.ts", 'export type { Lost } from "./b";'),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain("Lost");
  });
});
