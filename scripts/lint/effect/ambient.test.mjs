import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { collectWritable } from "../shared/mutable.mjs";
import { ambientGrants, checkAmbientAuthority, moduleState } from "./ambient.mjs";

const BELOW = "src/shared/api/chrome/storage.ts";
const ENTRYPOINT = "src/app/entrypoints/content/index.tsx";
function stateOf(code, ...others) {
  const files = [code, ...others].map((source, at) => parseModule(`src/m${at}.ts`, source));
  return moduleState(files[0].program, collectWritable(files));
}

describe("effect/ambient.mjs", () => {
  it("ambient: counts a global or a package as ambient authority, but not waiting or instanceof", () => {
    const grants = ambientGrants([
      { files: [BELOW], what: ["chrome.storage", "async", "Promise", "Promise.reject"] },
      { files: [BELOW, ENTRYPOINT], what: ["instanceof HTMLElement", "import react-dom/client"] },
      { files: [ENTRYPOINT], what: ["typeof SharedArrayBuffer", "fetch"] },
    ]);

    expect(grants.get(BELOW)).toEqual(["chrome.storage", "import react-dom/client"]);
    expect(grants.get(ENTRYPOINT)).toEqual([
      "import react-dom/client",
      "typeof SharedArrayBuffer",
      "fetch",
    ]);
  });

  it("ambient: counts a binding that can be written to at the top of a module as state", () => {
    for (const [code, binding] of [
      ["let cached = nothing();", "let cached"],
      ["export let count = 0;", "let count"],
      ["var legacy = 1;", "var legacy"],
      ["const sessions = new Map();", "const sessions"],
      ["const seen = new Set<string>();", "const seen"],
      ["const byNode = new WeakMap();", "const byNode"],
      ["const marked = new WeakSet();", "const marked"],
      ["const cache = { loaded: new Map(), loading: new Map() };", "const cache"],
      ["const caches = [new Set()];", "const caches"],
      ["const hosts: Set<string> = new Set(['a']);", "const hosts"],
      ["const cache: ReadonlyMap<string, X> = wrap(new Map());", "const cache"],
      ["export const { a } = { a: new Map() };", "const {…}"],
      ["const EVERY = /a/g;", "const EVERY"],
      ["const STICKY = /a/uy;", "const STICKY"],
      ["const EVERY = new RegExp(source, 'gu');", "const EVERY"],
      ["const SOME = new RegExp(source, flags);", "const SOME"],
      ["const held = { every: /a/g } as const;", "const held"],
      ["const NAMES: Array<string> = given;", "const NAMES"],
      ["const NAMES: string[] = given;", "const NAMES"],
      ["const PAIR: [string, number] = given;", "const PAIR"],
      ["const SIZES = { a: 1 };", "const SIZES"],
      ["const NAMES = ['a'];", "const NAMES"],
      ["const SIZES: Record<string, number> = { a: 1 };", "const SIZES"],
      ["const NAMES: string[] = ['a'];", "const NAMES"],
      ["const NAMES: Array<string> = ['a'];", "const NAMES"],
      ["const handlers = { run() {} } satisfies Handlers;", "const handlers"],
      ["const SIZES = { a: 1 } as Sizes;", "const SIZES"],
      [
        'import type { Sizes } from "./sizes"; const SIZES: Partial<Sizes> = { a: 1 };',
        "const SIZES",
      ],
    ]) {
      expect(stateOf(code), code).toEqual([binding]);
    }
    for (const [code, write] of [
      ["const holder = make(); export function bump() { holder.value = 1; }", "holder"],
      ["const holder = make(); export const bump = () => { holder.n.count++; };", "holder"],
      ["const slots = make(); export function put(v) { slots[0] = v; }", "slots"],
      ['import { shared } from "./shared"; export function put(v) { shared.value = v; }', "shared"],
      ['import * as config from "./config"; config.limit ||= 4;', "config"],
      [
        "const holder = make(); export function bump() { const h = holder; h.value = 1; }",
        "holder",
      ],
      ["const holder = make(); export function bump() { const { n } = holder; n.c++; }", "holder"],
      [
        "const holder = make(); const inner = holder.n; export const bump = () => { inner.c = 1; };",
        "holder",
      ],
      [
        "const holder = make(); export function bump() { let a = holder; const b = a; b.v = 1; }",
        "holder",
      ],
    ]) {
      expect(stateOf(code), code).toEqual([`write through ${write}`]);
    }
    for (const code of [
      "export function put(env, v) { env.vocab.charset = v; }",
      "export function size(canvas) { canvas.width = 4; const local = { n: 0 }; local.n += 1; }",
      "const LIMITS = { max: 4 } as const; export const max = () => LIMITS.max;",
      "const NAMES = ['a'] as const;",
      "const ONE = /a/u; const SOURCE = new RegExp(source); const PLAIN = new RegExp(source, 'iu');",
      "const match = (text) => text.replace(/a/g, ''); const made = new Other(source, 'g');",
      "const NAMES: readonly string[] = given; const PAIR: readonly [string, number] = given;",
      "const take: (names: string[]) => number = given;",
      "const handlers = { run() {} } as const satisfies Handlers;",
      "const SIZES: Readonly<Record<string, number>> = { a: 1 };",
      "const NAMES: readonly string[] = ['a'];",
      "const NAMES: ReadonlyArray<string> = ['a'];",
      'import type { Sizes } from "./sizes"; const SIZES: Sizes = { a: 1 };',
      "interface Sizes { readonly a: number } const SIZES: Sizes = { a: 1 };",
      "type Sizes = { readonly a: number }; export const SIZES: Sizes = { a: 1 };",
      "const LIMIT = 4; const NAME = 'a'; const made = make();",
      "const holder = make(); export function put(holder) { holder.value = 1; }",
      "const canvas = 1; export function size(env) { const canvas = env.make(); canvas.width = 4; }",
      "const holder = make(); export function copy() { const own = { ...holder }; own.value = 1; return own; }",
      "const make = () => ({ value: 0 }); export function fresh() { const own = make(); own.value = 1; return own; }",
    ]) {
      expect(stateOf(code), code).toEqual([]);
    }
    for (const code of [
      "const LIMIT = 4;",
      "const HOSTS: ReadonlySet<string> = new Set(['a']);",
      "function createCache() { return { loaded: new Map() }; }",
      "const createCache = () => new Map();",
      "export const handlers = { run: () => { const seen = new Set(); return seen; } } as const;",
      "declare let injected: string;",
    ]) {
      expect(stateOf(code), code).toEqual([]);
    }
  });

  it("ambient: the real effect/purity.toml grants ambient authority to the entrypoints only", () => {
    const files = [BELOW, ENTRYPOINT].map((rel) => parseModule(rel, ""));
    expect(
      checkAmbientAuthority(files).filter((error) => !error.includes("stale exception")),
    ).toEqual([]);
  });

  it("ambient: counts a constant as state when its type, or what made it, can be written to further in", () => {
    const CACHE =
      "export interface Cache { readonly loaded: Map<string, number> } export interface Slot { value: number } export interface Env { readonly cache: Cache } export type ShallowReadonly = Readonly<Env>;";
    const MAKERS = `${CACHE} export function createCache(): Cache { return { loaded: new Map() }; } export const createEnv = (): Env => ({ cache: createCache() }); export function createTable() { return new Map(); } export function wrap() { return createTable(); } export function createLabel(): string { return "a"; }`;
    for (const [code, binding] of [
      ['import type { Cache } from "./m1"; const cache: Cache = given;', "const cache"],
      ['import type { Slot } from "./m1"; const slot: Slot = { value: 1 };', "const slot"],
      ['import type { Env } from "./m1"; const env: Env = given;', "const env"],
      [
        'import type { ShallowReadonly } from "./m1"; const env: ShallowReadonly = given;',
        "const env",
      ],
      ['import type { Slot } from "./m1"; const slots: readonly Slot[] = [];', "const slots"],
      [
        'import type { Slot } from "./m1"; const slot: Readonly<Slot> = { value: 1 };',
        "const slot",
      ],
      ['import { createCache } from "./m1"; const cache = createCache();', "const cache"],
      ['import { createEnv } from "./m1"; const env = createEnv();', "const env"],
      ['import { createTable } from "./m1"; const table = createTable();', "const table"],
      ['import { wrap } from "./m1"; const table = wrap();', "const table"],
      [
        'import { createCache } from "./m1"; const held = { cache: createCache() } as const;',
        "const held",
      ],
    ]) {
      expect(stateOf(code, MAKERS), code).toEqual([binding]);
    }
    for (const code of [
      'import { createLabel } from "./m1"; const label = createLabel();',
      'import { createCache } from "./m1"; export const fresh = () => createCache();',
      'import type { Label } from "./m2"; const label: Label = given;',
    ]) {
      expect(
        stateOf(code, MAKERS, "export interface Label { readonly text: string }"),
        code,
      ).toEqual([]);
    }
  });

  it("ambient: counts an array a type holds, or a function gives back, as state, but not one a function takes", () => {
    const TYPES =
      "export interface Rows { readonly rows: string[] } export interface Pairs { readonly pair: [string, number] } export interface Frozen { readonly rows: readonly string[]; readonly add: (rows: string[]) => void; find(rows: number[]): string } export function listRows(): string[] { return []; } export function listFrozen(): readonly string[] { return []; }";
    for (const [code, binding] of [
      ['import type { Rows } from "./m1"; const rows: Rows = given;', "const rows"],
      ['import type { Pairs } from "./m1"; const pairs: Pairs = given;', "const pairs"],
      ['import { listRows } from "./m1"; const rows = listRows();', "const rows"],
    ]) {
      expect(stateOf(code, TYPES), code).toEqual([binding]);
    }
    for (const code of [
      'import type { Frozen } from "./m1"; const frozen: Frozen = given;',
      'import { listFrozen } from "./m1"; const rows = listFrozen();',
    ]) {
      expect(stateOf(code, TYPES), code).toEqual([]);
    }
  });

  it("ambient: counts handing what a module holds to a function that may write through that parameter", () => {
    const WRITERS =
      "export interface Slot { value: number } export function put(slot: Slot, value: number) { slot.value = value; } export const fill = (label: string, slot: Slot) => { slot.value = 1; }; export function read(slot: Readonly<{ value: number }>) { return slot.value; }";
    for (const [code, handed] of [
      [
        'import { put } from "./m1"; const SHARED = { value: 0 } as const; export const bump = () => put(SHARED, 1);',
        "hand SHARED to put",
      ],
      [
        'import { put } from "./m1"; import { SHARED } from "./m2"; export const bump = () => put(SHARED, 1);',
        "hand SHARED to put",
      ],
      [
        'import { fill } from "./m1"; import { SHARED } from "./m2"; export const bump = () => fill("a", SHARED);',
        "hand SHARED to fill",
      ],
      [
        'import { put } from "./m1"; import { SHARED } from "./m2"; export function bump() { const own = SHARED; put(own.inner, 1); }',
        "hand SHARED to put",
      ],
      [
        'import { put } from "./m1"; import { SHARED } from "./m2"; export const bump = () => put(SHARED as unknown as Slot, 1);',
        "hand SHARED to put",
      ],
      [
        'import { put } from "./m1"; import { SHARED } from "./m2"; export const bump = () => put(SHARED.inner!, 1);',
        "hand SHARED to put",
      ],
    ]) {
      expect(stateOf(code, WRITERS), code).toEqual([handed]);
    }
    for (const code of [
      'import { put } from "./m1"; export const bump = (env) => put(env.slot, 1);',
      'import { put } from "./m1"; export function bump() { const own = { value: 0 }; put(own, 1); }',
      'import { fill } from "./m1"; import { LABEL } from "./m2"; export const bump = (slot) => fill(LABEL, slot);',
      'import { read } from "./m1"; import { SHARED } from "./m2"; export const peek = () => read(SHARED);',
      'import { put } from "./m1"; import { makeSlot } from "./m2"; export const bump = () => put(makeSlot(), 1);',
    ]) {
      expect(stateOf(code, WRITERS), code).toEqual([]);
    }
  });
});
