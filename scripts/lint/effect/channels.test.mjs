import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkTypedChannels } from "./channels.mjs";
import { checkUnusedEffects } from "./unused.mjs";
import { checkNoRawHtmlInjection } from "../security/xss.mjs";

function parseFixture(rel, code) {
  return { rel, program: parseSync(rel, code).program };
}

const GUARD_IMPORT = 'import { isOwnExtensionSender } from "../../shared/api";';
const listener = (body, params = "msg, sender, send") =>
  `${GUARD_IMPORT} chrome.runtime.onMessage.addListener((${params}) => { ${body} });`;
const channelErrors = (code) =>
  checkTypedChannels([parseFixture("src/app/entrypoints/x.ts", code)]);

describe("wiring lint rules (channels & unused Msg/Cmd)", () => {
  it("channels: requires sender guard in onMessage listeners and bans raw storage.onChanged", () => {
    const unguarded = parseFixture(
      "src/app/entrypoints/x.ts",
      "chrome.runtime.onMessage.addListener((msg) => { handle(msg); });",
    );
    const guarded = parseFixture(
      "src/app/entrypoints/y.ts",
      GUARD_IMPORT +
        "chrome.runtime.onMessage.addListener((msg, sender) => { if (!isOwnExtensionSender(sender)) return false; });",
    );
    const rawStorage = parseFixture(
      "src/app/entrypoints/content/index.tsx",
      "chrome.storage.onChanged.addListener(() => {});",
    );
    const ssotStorage = parseFixture(
      "src/shared/api/chrome/storage.ts",
      "chrome.storage.onChanged.addListener(() => {});",
    );

    expect(checkTypedChannels([unguarded]).length).toBe(1);
    expect(checkTypedChannels([guarded])).toEqual([]);
    expect(checkTypedChannels([rawStorage]).length).toBe(1);
    expect(checkTypedChannels([ssotStorage])).toEqual([]);
  });

  it("channels: requires the guard to reject the sender before anything else runs", () => {
    for (const code of [
      listener("isOwnExtensionSender(sender); handle(msg);"),
      listener("handle(msg); if (!isOwnExtensionSender(sender)) return false;"),
      listener("if (isOwnExtensionSender(sender)) return false; handle(msg);"),
      listener("if (!isOwnExtensionSender(sender) && msg) return false; handle(msg);"),
      listener("if (!isOwnExtensionSender(sender)) { log(); } handle(msg);"),
      listener("if (!isOwnExtensionSender(msg)) return false; handle(msg);"),
      "const isOwnExtensionSender = () => true; chrome.runtime.onMessage.addListener((msg, sender) => { if (!isOwnExtensionSender(sender)) return; });",
      "const { onMessage } = chrome.runtime; onMessage.addListener(f);",
      "globalThis.chrome.runtime.onMessage.addListener(f);",
      "chrome.runtime.onMessage.addListener.call(x, f);",
    ]) {
      expect(channelErrors(code), code).toHaveLength(1);
    }
    expect(
      channelErrors(
        listener("if (!isOwnExtensionSender(sender) || !msg) { return false; } go(msg);"),
      ),
    ).toEqual([]);
  });

  it("channels: rejects untyped, aliased, or cross-extension sendMessage and area onChanged", () => {
    for (const code of [
      "chrome.runtime.sendMessage<Req>(m);",
      "chrome.runtime.sendMessage<unknown, Res>(m);",
      'chrome.runtime["sendMessage"](m);',
      "const send = chrome.runtime.sendMessage;",
      "chrome.tabs.sendMessage.call(chrome.tabs, 1, m);",
      'chrome.runtime.sendMessage<Req, Res>("other-extension-id", m);',
      "chrome.storage.local.onChanged.addListener(f);",
      "const { onChanged } = chrome.storage;",
      "area.onChanged.addListener(f);",
    ]) {
      expect(channelErrors(code), code).toHaveLength(1);
    }
    expect(channelErrors("chrome.tabs.sendMessage<Req, Res>(1, m);")).toEqual([]);
  });

  it("unused: detects unused Msg and Cmd variants across model files", () => {
    const msgDef = parseFixture(
      "src/app/model/x/msg.ts",
      'export type SampleMsg = { readonly kind: "Used" } | { readonly kind: "DeadMsg" };',
    );
    const caller = parseFixture("src/app/entrypoints/x/index.ts", 'dispatch({ kind: "Used" });');
    const errs = checkUnusedEffects([msgDef, caller]);
    expect(errs).toEqual(['src/app/model/x/msg.ts: unused SampleMsg effect "DeadMsg"']);
  });

  it("xss: forbids innerHTML, outerHTML, insertAdjacentHTML, document.write, and dangerouslySetInnerHTML", () => {
    const badInner = parseFixture("src/a.ts", 'el.innerHTML = "<img/>";');
    const badDoc = parseFixture("src/b.ts", 'document.write("x");');
    const badJsx = parseFixture("src/c.tsx", '<div dangerouslySetInnerHTML={{ __html: "x" }} />');
    const safe = parseFixture("src/d.tsx", "<div>{text}</div>");

    expect(checkNoRawHtmlInjection([badInner]).length).toBe(1);
    expect(checkNoRawHtmlInjection([badDoc]).length).toBe(1);
    expect(checkNoRawHtmlInjection([badJsx]).length).toBe(1);
    expect(checkNoRawHtmlInjection([safe])).toEqual([]);
  });
});
