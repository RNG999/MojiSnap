import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkWritesGoThroughState } from "./writes.mjs";

const TYPES =
  "export interface Slot { value: number } export interface Env { readonly slot: Slot } export interface Frozen { readonly value: number }";

function check(code) {
  return checkWritesGoThroughState([
    parseModule("src/features/x/api/a.ts", code),
    parseModule("src/features/x/api/types.ts", TYPES),
  ]);
}

describe("effect/writes.mjs", () => {
  it("rejects a write through a parameter whose type does not say it is state", () => {
    for (const [code, name] of [
      ["export function put(sizes: Record<string, number>) { sizes.a = 1; }", "sizes"],
      ["export function put(frozen: Frozen) { frozen.value = 1; }", "frozen"],
      ["export function put(box: { value: number }) { box.value += 1; }", "box"],
      ["export function put(box) { box.value = 1; }", "box"],
      ["export const put = (box) => { box.count++; };", "box"],
      ["export function put(frozen: Frozen) { const own = frozen; own.value = 1; }", "frozen"],
      ["export function put({ inner }: Frozen) { inner.value = 1; }", "inner"],
      ["export function put(frozen: Readonly<Frozen>) { frozen.value = 1; }", "frozen"],
      ["export function put(canvas: HTMLCanvasElement) { canvas.width = 4; }", "canvas"],
      ["try { run(); } catch (error) { error.name = 'a'; }", "error"],
    ]) {
      expect(check(code), code).toEqual([
        expect.stringContaining(`writes through the parameter "${name}"`),
      ]);
    }
  });

  it("accepts a write through a parameter of a type that can be written to, or through a value the function made", () => {
    for (const code of [
      "export function put(slot: Slot) { slot.value = 1; }",
      "export function put(env: Env) { env.slot.value = 1; }",
      "export function put({ slot }: Env) { slot.value = 1; }",
      "export function put(env: Env = fallback) { const { slot } = env; slot.value += 1; }",
      "export function put(cache: Map<string, number>, rows: string[]) { cache.size = 0; rows[0] = 'a'; }",
      "export function make(env) { const canvas = env.document.createElement('canvas'); canvas.width = 4; return canvas; }",
      "export function fill(n: number) { const data = new Float32Array(n); data[0] = 1; return data; }",
      "export function read(frozen: Frozen) { return frozen.value; }",
      "export function swap(frozen: Frozen) { let current = frozen; current = other; return current; }",
    ]) {
      expect(check(code), code).toEqual([]);
    }
  });
});
