import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { FETCH_EVASIONS } from "../shared/vitest/evasions.mjs";
import { checkEffectPurity } from "./purity.mjs";

const LAYERS = [
  "src/entities/x/model/a.ts",
  "src/features/x/api/a.ts",
  "src/app/entrypoints/x/index.ts",
  "src/widgets/x/ui/A.tsx",
];
const [MODEL] = LAYERS;
const GRANTED = "src/app/entrypoints/offscreen/index.ts";

const errorsIn = (code, rel = MODEL) => checkEffectPurity([parseModule(rel, code)]);

const FORBIDDEN = [
  ["const d = new Date();", '"Date"'],
  ["const t = Date.now();", '"Date.now"'],
  ["const { now } = Date;", '"Date.now"'],
  ["const p = new Promise(run);", '"Promise"'],
  ["const p = Promise.resolve(1);", '"Promise.resolve"'],
  ["setTimeout(run);", '"setTimeout"'],
  ["globalThis.setTimeout(run);", '"setTimeout"'],
  ["const later = setTimeout;", '"setTimeout"'],
  ["window.clearTimeout(1);", '"clearTimeout"'],
  ["const r = Math.random();", '"Math.random"'],
  ["const M = Math;", '"Math"'],
  ["const id = crypto.randomUUID();", '"crypto.randomUUID"'],
  ["const h = crypto.subtle.digest(a, b);", '"crypto.subtle"'],
  ["use(crypto, performance);", '"performance"'],
  ["const t = self.document.title;", '"document.title"'],
  ["const d = document;", '"document"'],
  ["const ok = typeof document;", '"typeof document"'],
  ["const ok = v instanceof HTMLElement;", '"instanceof HTMLElement"'],
  ["const el = new HTMLElement();", '"HTMLElement"'],
  ["const w = self.innerWidth;", '"innerWidth"'],
  ["const { innerHeight } = window;", '"innerHeight"'],
  ["new parent.Image();", '"Image"'],
  ["const all = globalThis;", '"globalThis"'],
  ["const w = window; w.scrollTo(0, 0);", '"globalThis"'],
  ['const b = localStorage.getItem("k");', '"localStorage.getItem"'],
  ["const c = location.href;", '"location.href"'],
  ["const d = structuredClone(value);", '"structuredClone"'],
  ["const e = new Intl.DateTimeFormat();", '"Intl.DateTimeFormat"'],
  ["const f = Intl;", '"Intl"'],
  ["chrome.runtime.id;", '"chrome.runtime"'],
  ["const c = chrome;", '"chrome"'],
  ["const { storage } = chrome;", '"chrome.storage"'],
  ["(chrome as C)!.runtime.id;", '"chrome.runtime"'],
  ["chrome[name].id;", '"chrome.*"'],
  ["declare const ort: O; ort.env;", '"ort.env"'],
  ['navigator["storage"].estimate();', '"navigator.storage"'],
  ["navigator.sendBeacon(url);", '"navigator.sendBeacon"'],
  ["const n = navigator;", '"navigator"'],
];

const ALLOWED = [
  "function add(a: number, b: number) { return a + b; }",
  "function f(document) { return document.title; }",
  "const window = { innerWidth: 1 }; window.innerWidth;",
  "function f(setTimeout, Date) { setTimeout(1); return Date.now(); }",
  "const o = { Date: 1, fetch: 2 }; o.Date; o.document; o.fetch;",
  'import { fetch } from "./own"; fetch(1);',
  "try { String(1); } catch (fetch) { fetch(); }",
  "type T = chrome.runtime.MessageSender; const f = (s: chrome.tabs.Tab) => s;",
  "const cast = (el) => el as HTMLInputElement;",
  "const a = Math.max(1, Number(null ?? 0)); const b = Object.keys({}); const c = new Map();",
  'const x = undefined; const d = new Intl.Segmenter("ja"); const e = JSON.parse("1");',
  "const bytes = new Uint8Array(4); const s = String(3); const ok = s instanceof Error;",
];

describe("effect/purity.mjs", () => {
  it("forbids async functions", () => {
    expect(errorsIn("async function f() { return 1; }")).toEqual([
      expect.stringContaining("async function"),
    ]);
  });

  it("forbids every unlisted global, named by its first member, in every layer", () => {
    for (const rel of LAYERS) {
      for (const [code, name] of FORBIDDEN) {
        const errors = errorsIn(`const value = 1; ${code}`, rel);
        expect(
          errors.some((error) => error.includes(`global ${name} is forbidden`)),
          `${rel}: ${code} -> ${errors}`,
        ).toBe(true);
      }
    }
  });

  it("rejects every spelling of a global reference", () => {
    for (const code of FETCH_EVASIONS) {
      expect(errorsIn(code).length, code).toBeGreaterThan(0);
    }
  });

  it("accepts listed globals, local names that shadow a global, property names and types", () => {
    for (const rel of LAYERS) {
      for (const code of ALLOWED) {
        expect(errorsIn(code, rel), `${rel}: ${code}`).toEqual([]);
      }
    }
  });

  it("forbids every unlisted package, unless only its types are imported", () => {
    for (const code of [
      'import * as ort from "onnxruntime-web";',
      'import { InferenceSession } from "onnxruntime-web/wasm";',
      'export { Tensor } from "onnxruntime-web";',
      'import "side-effect";',
      'const mod = import("react-dom/client");',
      'import { createRoot, type Root } from "react-dom/client";',
    ]) {
      expect(errorsIn(code), code).toEqual([expect.stringContaining('"import ')]);
    }
    for (const code of [
      'import type { Tensor } from "onnxruntime-web";',
      'import { type Root } from "react-dom/client";',
      'export type { Root } from "react-dom/client";',
      'type R = import("react-dom/client").Root;',
      'import { X } from "lucide-react"; import { style } from "@vanilla-extract/css";',
      'import { own } from "./own";',
    ]) {
      expect(errorsIn(code), code).toEqual([]);
    }
  });

  it("grants a file one member at a time, not the whole object", () => {
    const errors = errorsIn("navigator.storage.getDirectory(); navigator.sendBeacon(1);", GRANTED);
    expect(errors.filter((error) => !error.includes("stale exception"))).toEqual([
      expect.stringContaining('global "navigator.sendBeacon"'),
    ]);
  });
});
