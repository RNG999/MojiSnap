import { describe, expect, it } from "vitest";
import { parseModule } from "./ast.mjs";
import { collectGlobalUses } from "./globals.mjs";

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
