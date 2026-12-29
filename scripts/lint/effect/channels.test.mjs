import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkTypedChannels } from "./channels.mjs";
import { checkUnusedEffects } from "./unused.mjs";
import { checkNoRawHtmlInjection } from "./xss.mjs";

function parseFixture(rel, code) {
  return { rel, program: parseSync(rel, code).program };
}

describe("wiring lint rules (channels & unused Msg/Cmd)", () => {
  it("channels: requires sender guard in onMessage listeners and bans raw storage.onChanged", () => {
    const unguarded = parseFixture(
      "src/app/entrypoints/x.ts",
      "chrome.runtime.onMessage.addListener((msg) => { handle(msg); });",
    );
    const guarded = parseFixture(
      "src/app/entrypoints/y.ts",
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
