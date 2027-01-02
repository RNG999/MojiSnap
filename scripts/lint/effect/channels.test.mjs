import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkTypedChannels } from "./channels.mjs";

const channelErrors = (code) => checkTypedChannels([parseModule("src/app/entrypoints/x.ts", code)]);

const guardedListener = (param) =>
  `chrome.runtime.onMessage.addListener((${param}, sender) => { handle(sender); });`;

describe("effect/channels.mjs", () => {
  it("channels: takes the message as unknown and bans raw storage.onChanged", () => {
    const typedMessage = parseModule(
      "src/app/entrypoints/x.ts",
      "chrome.runtime.onMessage.addListener((msg) => { handle(msg); });",
    );
    const unknownMessage = parseModule(
      "src/app/entrypoints/y.ts",
      "chrome.runtime.onMessage.addListener((msg: unknown, sender) => { handle(msg, sender); });",
    );
    const rawStorage = parseModule(
      "src/app/entrypoints/content/index.tsx",
      "chrome.storage.onChanged.addListener(() => {});",
    );
    const subscribedStorage = parseModule(
      "src/app/entrypoints/content/index.tsx",
      "subscribeStorageChanges(runtime, { addListener: (f) => chrome.storage.onChanged.addListener(f) }, g);",
    );

    expect(checkTypedChannels([typedMessage]).length).toBe(1);
    expect(checkTypedChannels([unknownMessage])).toEqual([]);
    expect(checkTypedChannels([rawStorage]).length).toBe(1);
    expect(checkTypedChannels([subscribedStorage])).toEqual([]);
  });

  it("channels: rejects an onMessage that is aliased or reached another way", () => {
    for (const code of [
      "const { onMessage } = chrome.runtime; onMessage.addListener(f);",
      "globalThis.chrome.runtime.onMessage.addListener(f);",
      "chrome.runtime.onMessage.addListener.call(x, f);",
    ]) {
      expect(channelErrors(code), code).toHaveLength(1);
    }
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
    const untyped = parseModule(
      "src/app/entrypoints/x.ts",
      'chrome.runtime.sendMessage({ type: "ocr:warm" });',
    );
    const typed = parseModule(
      "src/app/entrypoints/y.ts",
      'chrome.runtime.sendMessage<ContentToBackgroundMsg, Res>({ type: "ocr:warm" });',
    );
    expect(checkTypedChannels([untyped]).length).toBe(1);
    expect(checkTypedChannels([typed])).toEqual([]);
  });
});

describe("channels: the message is unknown until parsed", () => {
  it("rejects a listener that gives the message a type without checking it", () => {
    for (const param of [
      "msg",
      "msg: BackgroundToContentMsg",
      "msg: any",
      "msg: object",
      "{ kind }",
    ]) {
      const errors = channelErrors(guardedListener(param));
      expect(errors, param).toHaveLength(1);
      expect(errors[0]).toContain('": unknown"');
    }
    expect(channelErrors(guardedListener("msg: unknown"))).toEqual([]);
  });
});
