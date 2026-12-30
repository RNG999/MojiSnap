import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkChromeApiAllowlist } from "./chrome.mjs";

function run(code, rel = "src/shared/api/x/a.tsx") {
  const { program, errors } = parseSync(rel, code, { sourceType: "module" });
  expect(errors, code).toEqual([]);
  return checkChromeApiAllowlist([{ rel, program }]);
}

describe("security/chrome.mjs", () => {
  it("rejects unreviewed APIs and aliases", () => {
    for (const code of [
      "chrome.storage.sync.set({ s });",
      "chrome.storage[area].set({ s });",
      "chrome.tabs.create({ url });",
      "chrome.runtime.onMessageExternal.addListener(f);",
      "chrome.runtime.onConnect.addListener(f);",
      "chrome.runtime.connectNative(n);",
      "globalThis.chrome.tabs.create({ url });",
      "const { runtime } = chrome;",
      "const { storage: { sync } } = chrome;",
      "const rt = chrome.runtime;",
      "const c = chrome;",
    ]) {
      expect(run(code).length, code).toBeGreaterThan(0);
    }
  });

  it("allows the reviewed surface", () => {
    for (const code of [
      "chrome.storage.local.get(k);",
      "const area = chrome.storage.session;",
      "Boolean(chrome.runtime?.id);",
      "chrome.tabs.query({});",
      "type S = chrome.storage.SyncStorageArea;",
      'const ok = typeof chrome !== "undefined";',
    ]) {
      expect(run(code), code).toEqual([]);
    }
  });
});
