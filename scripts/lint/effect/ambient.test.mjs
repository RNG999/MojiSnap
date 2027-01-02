import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { ambientGrants, checkAmbientAuthority, moduleState } from "./ambient.mjs";

const BELOW = "src/shared/api/chrome/storage.ts";
const ENTRYPOINT = "src/app/entrypoints/content/index.tsx";
const stateOf = (code) => moduleState(parseModule(BELOW, code).program);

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
    ]) {
      expect(stateOf(code), code).toEqual([binding]);
    }
    for (const [code, write] of [
      ["const holder = { value: 0 }; export function bump() { holder.value = 1; }", "holder"],
      [
        "const holder = { n: { count: 0 } }; export const bump = () => { holder.n.count++; };",
        "holder",
      ],
      ["const slots = [0]; export function put(v) { slots[0] = v; }", "slots"],
      ['import { shared } from "./shared"; export function put(v) { shared.value = v; }', "shared"],
      ['import * as config from "./config"; config.limit ||= 4;', "config"],
      [
        "const holder = { value: 0 }; export function bump() { const h = holder; h.value = 1; }",
        "holder",
      ],
      [
        "const holder = { n: { c: 0 } }; export function bump() { const { n } = holder; n.c++; }",
        "holder",
      ],
      [
        "const holder = { n: { c: 0 } }; const inner = holder.n; export const bump = () => { inner.c = 1; };",
        "holder",
      ],
      [
        "const holder = { v: 0 }; export function bump() { let a = holder; const b = a; b.v = 1; }",
        "holder",
      ],
    ]) {
      expect(stateOf(code), code).toEqual([`write through ${write}`]);
    }
    for (const code of [
      "export function put(env, v) { env.vocab.charset = v; }",
      "export function size(canvas) { canvas.width = 4; const local = { n: 0 }; local.n += 1; }",
      "const LIMITS = { max: 4 }; export const max = () => LIMITS.max;",
      "const holder = { value: 0 }; export function put(holder) { holder.value = 1; }",
      "const canvas = 1; export function size(env) { const canvas = env.make(); canvas.width = 4; }",
      "const holder = { value: 0 }; export function copy() { const own = { ...holder }; own.value = 1; return own; }",
      "const make = () => ({ value: 0 }); export function fresh() { const own = make(); own.value = 1; return own; }",
    ]) {
      expect(stateOf(code), code).toEqual([]);
    }
    for (const code of [
      "const LIMIT = 4;",
      "const HOSTS: ReadonlySet<string> = new Set(['a']);",
      "function createCache() { return { loaded: new Map() }; }",
      "const createCache = () => new Map();",
      "export const handlers = { run: () => { const seen = new Set(); return seen; } };",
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
});
