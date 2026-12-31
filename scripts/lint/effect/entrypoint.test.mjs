import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkContentEntrypointBoundary } from "./entrypoint.mjs";

const ENTRY = "src/app/entrypoints/content/index.tsx";
/** Uses every global entrypoint.toml grants the content entry point, so none of them reads as stale. */
const ENTRY_WIRING = `function mount(dispatch, listen, view) {
  if (!window.mojisnapMounted) { window.mojisnapMounted = true; }
  window.addEventListener("keydown", (e) => dispatch(e.key));
  chrome.runtime.onMessage.addListener(listen);
  const isField = (el) =>
    el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLElement;
  document.body.append(view(isField, Date.now(), window.innerWidth, window.innerHeight));
  return {
    setTimeout: (handler, ms) => window.setTimeout(handler, ms),
    clearTimeout: (id) => window.clearTimeout(id),
    requestAnimationFrame: (callback) => window.requestAnimationFrame(callback),
    matchMedia: (query) => window.matchMedia(query),
    removeEventListener: (type, listener) => window.removeEventListener(type, listener),
    writeText: (text) => navigator.clipboard.writeText(text),
    randomUUID: () => crypto.randomUUID(),
  };
}`;

describe("checkContentEntrypointBoundary", () => {
  it("forbids direct focus/blur and e.key branching in content entrypoint", () => {
    const badFocus = parseModule("src/app/entrypoints/content/index.tsx", "input.focus();");
    const badBlur = parseModule("src/app/entrypoints/content/index.tsx", "el.blur();");
    const badKey = parseModule(
      "src/app/entrypoints/content/index.tsx",
      'if (e.key === "Escape") { run(); }',
    );
    const okWiring = parseModule(ENTRY, ENTRY_WIRING);
    const otherFile = parseModule("src/app/api/content/interpreter.ts", "input.focus();");

    expect(checkContentEntrypointBoundary([badFocus]).some((e) => e.includes(".focus()"))).toBe(
      true,
    );
    expect(checkContentEntrypointBoundary([badBlur]).some((e) => e.includes(".blur()"))).toBe(true);
    expect(checkContentEntrypointBoundary([badKey]).some((e) => e.includes("keyboard key"))).toBe(
      true,
    );
    expect(checkContentEntrypointBoundary([okWiring, otherFile])).toEqual([]);
  });

  it("forbids direct window/document access in View layers including ContentApp", () => {
    const badWin = parseModule(
      "src/widgets/clipboard/ui/Bad.tsx",
      'window.addEventListener("keydown", () => {});',
    );
    const badDoc = parseModule(
      "src/shared/ui/components/Bad.tsx",
      'document.addEventListener("click", () => {});',
    );
    const badApp = parseModule(
      "src/app/entrypoints/content/ContentApp.tsx",
      "const h = window.innerHeight;",
    );
    const okEntry = parseModule(ENTRY, ENTRY_WIRING);
    expect(checkContentEntrypointBoundary([badWin]).length).toBe(1);
    expect(checkContentEntrypointBoundary([badDoc]).length).toBe(1);
    expect(checkContentEntrypointBoundary([badApp]).length).toBe(1);
    expect(checkContentEntrypointBoundary([okEntry])).toEqual([]);
    // Each global is granted by name: one the entry point was not granted is still an error there.
    const beyond = parseModule(ENTRY, `${ENTRY_WIRING} localStorage.clear();`);
    expect(checkContentEntrypointBoundary([beyond])).toEqual([
      expect.stringContaining("localStorage.clear"),
    ]);
  });
});

const VIEW = "src/widgets/x/ui/A.tsx";
const viewErrors = (code) => checkContentEntrypointBoundary([parseModule(VIEW, code)]);

describe("view globals", () => {
  it("rejects page globals however they are reached", () => {
    for (const code of [
      "const { innerHeight } = window;",
      "const h = innerHeight;",
      "const w = window; w.scrollTo(0, 0);",
      "const saved = localStorage.getItem(key);",
      "globalThis.document.title = name;",
      "const d = document;",
      "const now = Date.now();",
      "navigator.clipboard.writeText(text);",
    ]) {
      expect(viewErrors(code).length, code).toBeGreaterThan(0);
    }
  });

  it("accepts pure built-ins, local names and type positions", () => {
    for (const code of [
      "const View = (props) => Math.max(1, props.x === undefined ? 1 : 2);",
      "const s = String(3); const b = Boolean(s); const m = new Map(); const t = new Set();",
      "const cast = (el) => el as HTMLInputElement; const kinds = ['a'] as const;",
      "const View = ({ window }) => window.close();",
    ]) {
      expect(viewErrors(code), code).toEqual([]);
    }
  });
});
