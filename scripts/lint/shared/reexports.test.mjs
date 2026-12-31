import { describe, expect, it } from "vitest";
import { parseModule } from "./ast.mjs";
import { EVERY_NAME, forwardsOf, indexReExports, isReExported } from "./reexports.mjs";

const BARREL = "src/x/index.ts";
const byRel = new Map(
  ["src/x/a.ts", "src/x/b.ts", "src/x/c.ts", "src/x/d.ts"].map((rel) => [rel, true]),
);

function indexOf(code) {
  return indexReExports(BARREL, parseModule(BARREL, code).program, byRel);
}

const index = indexOf(`
  export { run, stop as halt } from "./a";
  export * as tools from "./b";
  export * from "./c";
  export * from "./d";
  export { outside } from "some-package";
  export const own = 1;
`);

describe("forwardsOf", () => {
  it("leads a named re-export to the name it has in its own module", () => {
    expect(forwardsOf(index, "run")).toEqual([["src/x/a.ts", "run"]]);
    expect(forwardsOf(index, "halt")).toEqual([["src/x/a.ts", "stop"]]);
  });

  it("leads a namespace re-export to the whole module", () => {
    expect(forwardsOf(index, "tools")).toEqual([["src/x/b.ts", EVERY_NAME]]);
  });

  it("looks for any other name behind every export *, and nowhere when there is none", () => {
    expect(forwardsOf(index, "own")).toEqual([
      ["src/x/c.ts", "own"],
      ["src/x/d.ts", "own"],
    ]);
    expect(forwardsOf(indexOf('export { run } from "./a";'), "own")).toEqual([]);
  });

  it("answers every re-export when asked for the whole module", () => {
    expect(forwardsOf(index, EVERY_NAME)).toEqual([
      ["src/x/a.ts", "run"],
      ["src/x/a.ts", "stop"],
      ["src/x/b.ts", EVERY_NAME],
      ["src/x/c.ts", EVERY_NAME],
      ["src/x/d.ts", EVERY_NAME],
    ]);
  });

  it("leaves out a re-export from a file it does not know", () => {
    expect(forwardsOf(index, "outside")).toEqual([
      ["src/x/c.ts", "outside"],
      ["src/x/d.ts", "outside"],
    ]);
    expect(isReExported(index, "outside")).toBe(false);
  });
});

describe("isReExported", () => {
  it("is true for a named or namespace re-export only", () => {
    expect(isReExported(index, "halt")).toBe(true);
    expect(isReExported(index, "tools")).toBe(true);
    expect(isReExported(index, "stop")).toBe(false);
    expect(isReExported(index, "own")).toBe(false);
  });
});
