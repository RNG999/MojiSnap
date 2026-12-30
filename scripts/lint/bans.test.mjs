import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkImmutability } from "./algebra/immutability.mjs";
import { checkNoNullable } from "./algebra/nullable.mjs";
import { checkTypedChannels } from "./effect/channels.mjs";
import { checkNoDiscardedEffects } from "./effect/discard.mjs";
import { checkFreerEncapsulation } from "./effect/encapsulation.mjs";
import { checkInterpreterBoundary } from "./effect/interpreter.mjs";
import { checkEffectPurity } from "./effect/purity.mjs";
import { checkWiringBoundary } from "./effect/wiring.mjs";
import { checkReachableModules } from "./fsd/deadcode.mjs";
import { checkDirectoryDirection } from "./fsd/direction.mjs";
import { checkPrivacyNoninterference } from "./security/privacy.mjs";
import { parseSourceFiles, parseTestFiles } from "./shared/ast.mjs";
import { SRC_DIR, walkFiles } from "./shared/files.mjs";
import { checkAriaAttributes } from "./style/aria.mjs";
import { checkUiPrimitives } from "./style/primitives.mjs";
import { checkStyleTokens } from "./style/tokens.mjs";
import { checkWireTestObligation } from "./test/wiretest.mjs";

/** meta/values.mjs requires each value a rule matches on to have a test that fails without it. */
function errorsOf(check, rel, code) {
  return check([{ rel, program: parseSync(rel, code, { sourceType: "module" }).program }]);
}

function parse(rel, code) {
  return { rel, program: parseSync(rel, code).program };
}

const MODEL = "src/entities/x/model/a.ts";
const SHELL = "src/app/api/x.ts";
const VIEW = "src/widgets/x/ui/A.tsx";
const STYLE = "src/widgets/x/ui/a.css.ts";

/** [check, file, code, text the reported error must contain] */
const FORBIDDEN = [
  ...["sort", "reverse", "splice", "pop", "shift", "unshift", "push", "fill", "copyWithin"].map(
    (method) => [checkImmutability, MODEL, `xs.${method}(1);`, `.${method}()`],
  ),
  [checkImmutability, MODEL, "Object.assign(a, b);", "Object.assign"],
  [checkImmutability, MODEL, "delete a.b;", '"delete"'],
  [checkNoNullable, MODEL, "const f = (): Promise<A | undefined> => g();", "return type"],
  ...["pure", "perform", "flatMap", "map", "subst"].map((name) => [
    checkNoDiscardedEffects,
    MODEL,
    `${name}(x);`,
    `"${name}()"`,
  ]),
  [checkFreerEncapsulation, MODEL, 'const e = { tag: "pure", value: 1 };', 'tag "pure"'],
  [checkInterpreterBoundary, MODEL, "interpretSync(program, handlers);", "interpretSync()"],
  [checkEffectPurity, MODEL, "const d = new Date();", "new Date()"],
  [checkEffectPurity, MODEL, "const p = new Promise(run);", "new Promise()"],
  ...["requestAnimationFrame", "setInterval", "setTimeout"].map((name) => [
    checkEffectPurity,
    MODEL,
    `${name}(run);`,
    `"${name}()"`,
  ]),
  [checkEffectPurity, MODEL, "const t = document.title;", '"document.*"'],
  ...["pure", "flatMap", "createWire", "ocrPerform"].map((name) => [
    checkWiringBoundary,
    SHELL,
    `const e = ${name}(x);`,
    `"${name}()"`,
  ]),
  ...["XMLHttpRequest", "WebSocketStream", "EventSource", "webkitRTCPeerConnection"].map((name) => [
    checkPrivacyNoninterference,
    MODEL,
    `const c = new ${name}(url);`,
    `${name} is forbidden`,
  ]),
  [checkPrivacyNoninterference, MODEL, "fetchLater(url);", "fetchLater is forbidden"],
  [checkPrivacyNoninterference, MODEL, "form.requestSubmit();", "requestSubmit()"],
  [checkPrivacyNoninterference, MODEL, "location.replace(url);", "location"],
  ...["frames", "parent", "top"].map((name) => [
    checkPrivacyNoninterference,
    MODEL,
    `const c = new ${name}.WebSocket(url);`,
    "WebSocket is forbidden",
  ]),
  [
    checkPrivacyNoninterference,
    MODEL,
    "const c = new iframe.contentWindow.WebSocket(url);",
    "WebSocket is forbidden",
  ],
  [checkAriaAttributes, VIEW, "<div onClick={() => go()} />", "<div>"],
  ...["a", "button", "input", "select", "textarea"].map((tag) => [
    checkAriaAttributes,
    VIEW,
    `<${tag} />`,
    `<${tag}>`,
  ]),
  ...["a", "select", "textarea"].map((tag) => [
    checkUiPrimitives,
    VIEW,
    `<${tag} aria-label="x" />`,
    `raw <${tag}>`,
  ]),
  [checkStyleTokens, STYLE, 'style({ transition: "opacity 1s" });', "raw transition"],
  [checkStyleTokens, STYLE, 'style({ animation: "spin 1s" });', "raw animation"],
  [checkStyleTokens, STYLE, 'style({ borderRadius: "4px" });', "raw borderRadius"],
  [checkStyleTokens, STYLE, 'style({ boxShadow: "0 0 1px" });', "raw boxShadow"],
  [checkStyleTokens, STYLE, 'style({ fontFamily: "Arial" });', "raw fontFamily"],
  [checkStyleTokens, STYLE, 'style({ fontSize: "12px" });', "raw fontSize"],
  [checkStyleTokens, STYLE, 'style({ anchorName: "--a" });', "raw anchorName"],
  [checkStyleTokens, STYLE, 'style({ positionAnchor: "--a" });', "raw positionAnchor"],
  [checkStyleTokens, VIEW, "<svg strokeWidth={2} />", "strokeWidth"],
  [checkStyleTokens, VIEW, '<path fill="#fff" />', "JSX fill"],
  [checkStyleTokens, VIEW, '<path stroke="#fff" />', "JSX stroke"],
  [
    checkWireTestObligation,
    "src/entities/x/model/w.ts",
    "export const w = composeWire(a, b);",
    "w.ts",
  ],
  [checkWireTestObligation, "src/entities/x/model/w.ts", "export const w: Wire<A> = x;", "w.ts"],
];

/** [check, file, code that must be accepted] */
const ACCEPTED = [
  [
    checkTypedChannels,
    "src/app/entrypoints/x.ts",
    'import { isOffscreenSender } from "../../shared/api"; chrome.runtime.onMessage.addListener((msg, sender) => { if (!isOffscreenSender(sender)) return false; });',
  ],
  [checkPrivacyNoninterference, MODEL, 'const has = typeof XMLHttpRequest !== "undefined";'],
  [checkPrivacyNoninterference, MODEL, 'const has = typeof fetch === "function";'],
  [checkAriaAttributes, VIEW, '<button aria-labelledby="title" />'],
];

describe("every value a rule matches on", () => {
  it("is reported when the code uses it", () => {
    for (const [check, rel, code, expected] of FORBIDDEN) {
      const errors = errorsOf(check, rel, code);
      expect(
        errors.some((error) => error.includes(expected)),
        `${code} -> ${errors}`,
      ).toBe(true);
    }
  });

  it("is accepted where the rule says it is fine", () => {
    for (const [check, rel, code] of ACCEPTED) {
      expect(errorsOf(check, rel, code), code).toEqual([]);
    }
  });

  it("does not count type-only exports as values", () => {
    const errors = checkReachableModules(
      [
        parse("src/app/entrypoints/x/index.ts", 'import { v } from "../../../shared/lib/m";\nv();'),
        parse(
          "src/shared/lib/m.ts",
          "type A = 1; type B = 2; export const v = () => 1; export type { A }; export { type B };",
        ),
      ],
      [],
    );
    expect(errors).toEqual([]);
  });

  it("finds a dependency cycle between the top-level directories of src", () => {
    const errors = checkDirectoryDirection([
      parse("src/aaa/one.ts", 'import { two } from "../bbb/two"; export const one = two;'),
      parse("src/bbb/two.ts", 'import { one } from "../aaa/one"; export const two = one;'),
    ]);
    expect(errors.some((error) => error.startsWith("src/: circular runtime dependency"))).toBe(
      true,
    );
  });

  it("parses the real sources, so that no rule silently runs on nothing", () => {
    const allFiles = walkFiles(SRC_DIR);
    const sources = parseSourceFiles(allFiles).map(({ rel }) => rel);
    const tests = parseTestFiles(allFiles).map(({ rel }) => rel);
    expect(sources).toContain("src/shared/model/effect.ts");
    expect(sources).toContain("src/app/entrypoints/content/index.tsx");
    expect(tests).toContain("src/app/model/content/update.test.ts");
    expect(sources.filter((rel) => tests.includes(rel))).toEqual([]);
  });
});
