import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkEffectPurity } from "./purity.mjs";

const MODEL = "src/entities/x/model/a.ts";
const HANDLER = "src/features/x/api/a.ts";

const FORBIDDEN = [
  ["const d = new Date();", "new Date()"],
  ["const p = new Promise(run);", "new Promise()"],
  ...["requestAnimationFrame", "setInterval", "setTimeout"].map((name) => [
    `${name}(run);`,
    `"${name}()"`,
  ]),
  ["const t = document.title;", '"document.*"'],
  ["const t = self.document.title;", '"document.*"'],
  ["const ok = typeof document;", '"document.*"'],
  ["globalThis.setTimeout(run);", '"setTimeout()"'],
  ["window.setInterval(run);", '"setInterval()"'],
  ["const later = setTimeout;", '"setTimeout()"'],
  ["const { now } = Date;", '"Date.now()"'],
  ["const now = Date.now;", '"Date.now()"'],
  ["const id = crypto.randomUUID();", '"crypto.randomUUID()"'],
  ["crypto.getRandomValues(bytes);", '"crypto.getRandomValues()"'],
  ["const t = performance.now();", '"performance.now()"'],
  ["const D = Date;", '"Date" escapes as a value'],
  ["const M = Math;", '"Math" escapes as a value'],
  ["use(crypto, performance);", '"crypto" escapes as a value'],
  ["use(crypto, performance);", '"performance" escapes as a value'],
  ["const w = self.innerWidth;", '"window.*"'],
  ["globalThis.crossOriginIsolated;", '"window.*"'],
  ["top.close();", '"window.*"'],
  ["new parent.Image();", '"window.*"'],
  ["frames.length;", '"window.*"'],
];

const ALLOWED = [
  "function f(document) { return document.title; }",
  "const window = { innerWidth: 1 }; window.innerWidth;",
  "function f(setTimeout, Date) { setTimeout(1); return Date.now(); }",
  "const h = await crypto.subtle.digest(a, b); Math.max(1, 2); Date.parse(s);",
  "const p = Promise.resolve(1); const o = { Date: 1 }; o.Date; o.document;",
  "const ok = value instanceof Promise;",
];

const pure = (code) => checkEffectPurity([parseModule(MODEL, code)]);
const handler = (rel) => checkEffectPurity([parseModule(rel, "const a = navigator.userAgent;")]);

describe("effect/purity.mjs", () => {
  it("catches async, timers, Date.now, Math.random, and DOM globals in pure layers", () => {
    const badAsync = parseModule("src/entities/x/model/a.ts", "async function f() { return 1; }");
    const badClock = parseModule("src/entities/x/model/b.ts", "const t = Date.now();");
    const badRand = parseModule("src/entities/x/model/c.ts", "const r = Math.random();");
    const badDom = parseModule("src/entities/x/model/d.ts", "const h = window.innerHeight;");
    const good = parseModule(
      "src/entities/x/model/e.ts",
      "export const add = (a: number, b: number) => a + b;",
    );

    expect(checkEffectPurity([badAsync]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([badClock]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([badRand]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([badDom]).length).toBeGreaterThan(0);
    expect(checkEffectPurity([good])).toEqual([]);
  });

  it("follows bindings, so a local name that shadows a global is not reported", () => {
    for (const code of ALLOWED) {
      const errors = checkEffectPurity([parseModule(HANDLER, code)]).filter(
        (error) => !error.includes("async"),
      );
      expect(errors, code).toEqual([]);
    }
  });

  it("lets a pure layer use only the globals the .toml lists", () => {
    expect(
      pure(
        "const a = Math.max(1, Number(x ?? 0)); const b = Object.keys({}); const c = new Map();" +
          'const x = undefined; const d = new Intl.Segmenter("ja"); const e = JSON.parse("1");',
      ),
    ).toEqual([]);
    for (const [code, name] of [
      ["const a = navigator.userAgent;", '"navigator"'],
      ['const b = localStorage.getItem("k");', '"localStorage"'],
      ["const c = location.href;", '"location"'],
      ["const d = structuredClone(value);", '"structuredClone"'],
      ["const e = new Intl.DateTimeFormat();", '"Intl.DateTimeFormat"'],
      ["const f = Intl;", '"Intl" is not'],
      ["const g = globalThis;", '"window.*"'],
    ]) {
      const errors = pure(`const value = 1; ${code}`);
      expect(errors, code).toHaveLength(1);
      expect(errors[0]).toContain(name);
    }
  });

  it("leaves the handler layers to the rules that judge their globals", () => {
    expect(handler(HANDLER)).toEqual([]);
    expect(handler("src/app/entrypoints/x/index.ts")).toEqual([]);
  });

  it("reports every value it matches on when the code uses it", () => {
    for (const [code, expected] of FORBIDDEN) {
      const errors = checkEffectPurity([parseModule(MODEL, code)]);
      expect(
        errors.some((error) => error.includes(expected)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });
});
