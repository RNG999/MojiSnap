/**
 * Ways to reach the global `fetch` without writing a plain `fetch(…)`. Every rule that forbids
 * fetch must reject all of them, so its tests share this list.
 */
export const FETCH_EVASIONS = [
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
