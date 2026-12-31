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

describe("effect/signature.mjs", () => {
  it("transitive fail-closed allowlist rejects Promise, DOM, WebSocket, and nested capability escapes", () => {
    const badPromise = parseModule(
      "src/entities/x/model/ops.ts",
      "export interface BadAnswers { readonly Foo: Promise<string> }",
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
