import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkTypedChannels } from "./channels.mjs";

function parseFixture(rel, code) {
  return { rel, program: parseSync(rel, code).program };
}

const GUARD_IMPORT = 'import { isOwnExtensionSender } from "../../shared/api";';
const listener = (body, params = "msg: unknown, sender, send") =>
  `${GUARD_IMPORT} chrome.runtime.onMessage.addListener((${params}) => { ${body} });`;
const channelErrors = (code) =>
  checkTypedChannels([parseFixture("src/app/entrypoints/x.ts", code)]);

const guardedListener = (param) =>
  `${GUARD_IMPORT} chrome.runtime.onMessage.addListener((${param}, sender) => { if (!isOwnExtensionSender(sender)) return false; });`;

describe("effect/channels.mjs", () => {
  it("channels: requires sender guard in onMessage listeners and bans raw storage.onChanged", () => {
    const unguarded = parseFixture(
      "src/app/entrypoints/x.ts",
      "chrome.runtime.onMessage.addListener((msg) => { handle(msg); });",
    );
    const guarded = parseFixture(
      "src/app/entrypoints/y.ts",
      GUARD_IMPORT +
        "chrome.runtime.onMessage.addListener((msg: unknown, sender) => { if (!isOwnExtensionSender(sender)) return false; });",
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
      "const isOwnExtensionSender = () => true; chrome.runtime.onMessage.addListener((msg: unknown, sender) => { if (!isOwnExtensionSender(sender)) return; });",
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

  it("channels: requires explicit type argument on chrome.*.sendMessage calls", () => {
    const untyped = parseFixture(
      "src/app/entrypoints/x.ts",
      'chrome.runtime.sendMessage({ type: "ocr:warm" });',
    );
    const typed = parseFixture(
      "src/app/entrypoints/y.ts",
      'chrome.runtime.sendMessage<ContentToBgMsg, Res>({ type: "ocr:warm" });',
    );
    expect(checkTypedChannels([untyped]).length).toBe(1);
    expect(checkTypedChannels([typed])).toEqual([]);
  });

  it("channels: accepts the offscreen sender guard", () => {
    const code =
      'import { isOffscreenSender } from "../../shared/api"; chrome.runtime.onMessage.addListener((msg: unknown, sender) => { if (!isOffscreenSender(sender)) return false; });';
    expect(channelErrors(code), code).toEqual([]);
  });
});

describe("channels: the message is unknown until parsed", () => {
  it("rejects a listener that gives the message a type without checking it", () => {
    for (const param of ["msg", "msg: BgToContentMsg", "msg: any", "msg: object", "{ kind }"]) {
      const errors = channelErrors(guardedListener(param));
      expect(errors, param).toHaveLength(1);
      expect(errors[0]).toContain('": unknown"');
    }
    expect(channelErrors(guardedListener("msg: unknown"))).toEqual([]);
  });
});
