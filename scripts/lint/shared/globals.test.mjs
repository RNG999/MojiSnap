import { describe, expect, it } from "vitest";
import { parseModule } from "./ast.mjs";
import { collectBindingUses, collectGlobalUses, originOf } from "./globals.mjs";
import { isModuleLevel } from "./scopes.mjs";

function usesIn(code) {
  return collectGlobalUses(parseModule("src/a.ts", code).program).map(
    ({ path, role }) => `${role} ${path.join(".")}`,
  );
}

describe("shared/globals.mjs collectGlobalUses", () => {
  it("collects the earlier operands of a comma expression, not only the one it evaluates to", () => {
    expect(usesIn('(fetch("u"), eval("x"), chrome).tabs.query();').toSorted()).toEqual([
      "call chrome.tabs.query",
      "call eval",
      "call fetch",
    ]);
    expect(usesIn("const { tabs } = (fetch(1), chrome);").toSorted()).toEqual([
      "call fetch",
      "value chrome.tabs",
    ]);
    expect(usesIn("(fetch(1), chrome);").toSorted()).toEqual(["call fetch", "value chrome"]);
  });
});

function boundUsesIn(code) {
  return collectBindingUses(parseModule("src/a.ts", code).program).map(
    ({ binding, path, role, written }) =>
      `${written ? "write" : role} ${path.join(".")} -> ${binding.kind} ${originOf(binding).name}${isModuleLevel(originOf(binding)) ? " (module)" : ""}`,
  );
}

describe("shared/globals.mjs collectBindingUses", () => {
  it("resolves a name in the scope it is used in, so a parameter hides a module-level one", () => {
    expect(
      boundUsesIn("const holder = {}; function put(holder) { holder.value = 1; } holder.other;"),
    ).toEqual(
      expect.arrayContaining([
        "write holder.value -> param holder",
        "value holder.other -> const holder (module)",
      ]),
    );
  });

  it("gives a call, an assignment and an update their access path from the name", () => {
    expect(
      boundUsesIn(
        'import { make } from "./make"; const box = make(); box.a.b = 1; box.n++; box["k"]();',
      ),
    ).toEqual(
      expect.arrayContaining([
        "call make -> import make (module)",
        "write box.a.b -> const box (module)",
        "write box.n -> const box (module)",
        "call box.k -> const box (module)",
      ]),
    );
  });

  it("knows a function by its declaration, and a named function expression from inside it", () => {
    expect(boundUsesIn("function f() {} f(); const g = function inner() { inner(); };")).toEqual(
      expect.arrayContaining(["call f -> function f (module)", "call inner -> function inner"]),
    );
  });

  it("follows a name back through the names it was taken from, but not through a call", () => {
    const uses = boundUsesIn(
      "const holder = { n: {} }; function f() { const h = holder; const { n } = h; const m = h.n; n.x = 1; m.y = 2; const own = copy(h); own.z = 3; }",
    );
    expect(uses).toEqual(
      expect.arrayContaining([
        "write n.x -> const holder (module)",
        "write m.y -> const holder (module)",
        "write own.z -> const own",
      ]),
    );
  });

  it("still reports what is not declared as a global, and a computed key as a use of its own", () => {
    expect(usesIn("const box = {}; box[fetch(u)] = 1;")).toEqual(["call fetch", "value u"]);
    expect(boundUsesIn("const box = {}; box[fetch(u)] = 1;")).toEqual(
      expect.arrayContaining(["write box.* -> const box (module)"]),
    );
  });
});
