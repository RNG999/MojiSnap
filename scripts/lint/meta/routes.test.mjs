import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { checkRouteTable, functionsRunBy, rulesReporting } from "./routes.mjs";

const TABLE = JSON.parse(
  fs.readFileSync(new URL("../proofs/routes.json", import.meta.url), "utf8"),
);
const CAST = {
  runs: "go",
  code: "(shot: Shot) => (shot as unknown as { readonly go: () => void }).go()",
  lint: ["algebra/casts"],
};
const TEMPLATE = { runs: "toString", code: "(shot: Shot) => `${shot}`", open: true };
const seen = (changes = {}) => ({ types: [], lint: [], oxlint: [], ran: ["go"], ...changes });
const errorsOf = (route, observed) => checkRouteTable([route], [observed]);

describe("meta/routes.mjs", () => {
  it("the structure rules report what the table of this repository says", () => {
    for (const route of TABLE) {
      expect(rulesReporting(route), route.code).toEqual(route.lint ?? []);
    }
  });

  it("the ways in the table run the hidden function they name", async () => {
    for (const route of TABLE) {
      expect(await functionsRunBy(route), route.code).toContain(route.runs);
    }
  });

  it("accepts a way that is stopped by what the table says", () => {
    expect(errorsOf(CAST, seen({ lint: ["algebra/casts"] }))).toEqual([]);
    expect(errorsOf(TEMPLATE, seen({ ran: ["toString"] }))).toEqual([]);
  });

  it("rejects a way that something else stops, or that nothing stops any more", () => {
    expect(errorsOf(CAST, seen({ lint: ["effect/purity"] }))).toEqual([
      expect.stringContaining("lint is [algebra/casts] in the table, but [effect/purity]"),
    ]);
    expect(errorsOf(CAST, seen({ lint: ["algebra/casts"], types: ["TS2339"] }))).toEqual([
      expect.stringContaining("types is [] in the table, but [TS2339]"),
    ]);
    expect(errorsOf(CAST, seen())).toEqual([
      expect.stringContaining("lint is [algebra/casts] in the table, but []"),
      expect.stringContaining("nothing stops it"),
    ]);
  });

  it("rejects a way that is not marked as what it is", () => {
    expect(errorsOf({ ...TEMPLATE, open: false }, seen({ ran: ["toString"] }))).toEqual([
      expect.stringContaining("nothing stops it"),
    ]);
    expect(errorsOf({ ...CAST, open: true }, seen({ lint: ["algebra/casts"] }))).toEqual([
      expect.stringContaining("is marked open, but it is stopped"),
    ]);
  });

  it("rejects a way that does not reach the function", () => {
    expect(errorsOf(CAST, seen({ lint: ["algebra/casts"], ran: [] }))).toEqual([
      expect.stringContaining("does not run go"),
    ]);
  });
});
