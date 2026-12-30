import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoDirectIo } from "./io.mjs";

function run(code, rel = "src/shared/api/x/a.tsx") {
  const { program, errors } = parseSync(rel, code, { sourceType: "module" });
  expect(errors, code).toEqual([]);
  return checkNoDirectIo([{ rel, program }]);
}

const FETCH_EVASIONS = [
  "globalThis.fetch(u);",
  "window.fetch(u);",
  "self.window.fetch(u);",
  'globalThis["fetch"](u);',
  "document.defaultView.fetch(u);",
  "const f = fetch; f(u);",
  "const { fetch: f } = globalThis; f(u);",
  "let f; ({ fetch: f } = window);",
  "function g({ fetch: f } = globalThis) { f(u); }",
  "fetch.call(undefined, u);",
  "urls.map(fetch);",
  "(fetch)(u);",
  "(0, fetch)(u);",
  "fetch!(u);",
  "(fetch as F)(u);",
  "fetch?.(u);",
  "const api = { fetch };",
  "declare const fetch: F; fetch(u);",
  "{ const fetch = 1; } fetch(u);",
];

describe("effect/io.mjs", () => {
  it("catches direct I/O in a pure layer", () => {
    const rel = "src/entities/x/model/a.ts";
    const { program } = parseSync(rel, 'const r = fetch("https://example.com");', {
      sourceType: "module",
    });
    expect(checkNoDirectIo([{ rel, program }]).length).toBeGreaterThan(0);
  });

  it("rejects every spelling of a global IO reference", () => {
    for (const code of [
      ...FETCH_EVASIONS,
      "globalThis.chrome.runtime.id;",
      "const c = chrome;",
      "const { storage } = chrome;",
      "chrome!.runtime.id;",
      "(chrome as C).runtime.id;",
      "declare const ort: O; ort.env;",
      'import * as ort from "onnxruntime-web";',
      'import { InferenceSession } from "onnxruntime-web/wasm";',
      'navigator["storage"].estimate();',
      "globalThis.navigator.storage.estimate();",
      "const { storage } = navigator;",
      "const n = navigator;",
    ]) {
      expect(run(code).length, code).toBeGreaterThan(0);
    }
  });

  it("allows same-named locals, property names, types and typeof checks", () => {
    for (const code of [
      "function f(fetch: F, chrome: C) { fetch(chrome.runtime); }",
      'import { fetch } from "./own"; fetch(u);',
      "const api = { fetch: 1, chrome: 2 }; api.fetch; api.chrome;",
      "const { fetch } = props; fetch();",
      "type T = chrome.runtime.MessageSender; const f = (s: chrome.tabs.Tab) => s;",
      'const ok = typeof chrome !== "undefined";',
      "navigator.hardwareConcurrency;",
      'import type { Tensor } from "onnxruntime-web";',
      "try { x(); } catch (fetch) { fetch(); }",
      "for (const ort of xs) { ort.run(); }",
    ]) {
      expect(run(code), code).toEqual([]);
    }
  });
});
