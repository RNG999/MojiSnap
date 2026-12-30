import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkEffectSignatures } from "./signature.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const MODEL = "src/entities/x/model/a.ts";
const signatureErrors = (code) => checkEffectSignatures([parse(MODEL, code)]);

describe("effect/signature.mjs", () => {
  it("transitive fail-closed allowlist rejects Promise, DOM, WebSocket, and nested capability escapes", () => {
    const badPromise = parse(
      "src/entities/x/model/ops.ts",
      "export interface BadAnswers { readonly Foo: Promise<string> }",
    );
    const badWebSocket = parse(
      "src/entities/x/model/ops2.ts",
      'export type BadOp = { readonly kind: "Send"; readonly sock: WebSocket };',
    );
    const nestedBadTypes = parse(
      "src/entities/x/model/types.ts",
      "export interface NestedBox { readonly canvas: HTMLCanvasElement; readonly onDone: () => void }",
    );
    const nestedOp = parse(
      "src/entities/x/model/ops3.ts",
      'import type { NestedBox } from "./types"; export type NestedOp = { readonly kind: "Use"; readonly box: NestedBox };',
    );
    const goodTypes = parse(
      "src/entities/x/model/ok-types.ts",
      "export interface OkBox { readonly x: number; readonly label: string }",
    );
    const good = parse(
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
});
