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
   export type OutcomesOf<Op extends Kinded> = { readonly [K in Op["kind"]]: unknown };
   export type Effect<Op extends Kinded, Outcomes extends OutcomesOf<Op>, A> = { readonly op: Op; readonly outcomes: Outcomes; readonly a: A };
   export function perform<Op extends Kinded, Outcomes extends OutcomesOf<Op>, O extends Op>(op: O): Effect<Op, Outcomes, 1> { return op; }
   export const relay = <Cmd extends Kinded, Op extends Cmd, Outcomes extends OutcomesOf<Op>, Out>(out: Out) => out;
   export type Tagged<U extends Kinded> = U;`,
);
const USER = "src/entities/x/model/use.ts";
const usedAs = (code) =>
  checkEffectSignatures([
    CORE,
    parseModule(
      USER,
      `import { perform, relay, type Effect, type Tagged } from "../../../shared/model/effect"; ${code}`,
    ),
  ]);
const BAD = 'type Instruction = { readonly kind: "Go"; readonly done: () => void };';
const REPLIES = "interface Replies { readonly Go: Promise<number> }";
const GOOD = 'type Step = { readonly kind: "Go" }; interface Done { readonly Go: number }';

describe("types given where a generic expects operations or outcomes", () => {
  it("are judged whatever they are named, in a type, a call and an arrow function's call", () => {
    for (const [code, name] of [
      [`${BAD} ${GOOD} type P = Effect<Instruction, Done, 1>;`, '"Instruction"'],
      [`${REPLIES} ${GOOD} type P = Effect<Step, Replies, 1>;`, '"Replies"'],
      [`${BAD} ${GOOD} const p = perform<Instruction, Done, Instruction>(op);`, '"Instruction"'],
      [`${BAD} ${GOOD} const r = relay<Instruction, Step, Done, 1>(1);`, '"Instruction"'],
      [
        `${GOOD} type P = Effect<{ readonly kind: "Go"; readonly el: HTMLElement }, Done, 1>;`,
        "type argument of Effect",
      ],
    ]) {
      const errors = usedAs(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0]).toContain(name);
    }
  });

  it("are not judged in the other positions, nor when they are the type parameters in scope", () => {
    expect(usedAs(`${GOOD} type P = Effect<Step, Done, () => void>;`)).toEqual([]);
    expect(usedAs(`${BAD} type T = Tagged<Instruction>;`)).toEqual([]);
    expect(
      usedAs(
        `${GOOD} function lift<Op extends Step, An extends Done>(e: Effect<Op, An, 1>) { return e; }`,
      ),
    ).toEqual([]);
    expect(usedAs(`${GOOD} type P = Effect<Step, Done, 1>;`)).toEqual([]);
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
    const good = parseModule(
      "src/entities/x/model/ok.ts",
      'import type { OkBox } from "./ok-types"; export type GoodOp = { readonly kind: "Echo"; readonly box: OkBox; readonly items: readonly string[] };',
    );
    expect(checkEffectSignatures([badPromise]).length).toBe(1);
    expect(checkEffectSignatures([badWebSocket]).length).toBe(1);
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
