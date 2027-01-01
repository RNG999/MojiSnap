import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { copyAsData } from "../../../src/shared/model/data";
import { runRoute, valueHiding } from "./routes.mjs";

const TABLE = JSON.parse(
  fs.readFileSync(new URL("../proofs/routes.json", import.meta.url), "utf8"),
);

describe("shared/routes.mjs", () => {
  it.each(TABLE)("$code runs the function it names", async (route) => {
    const ran = [];
    await runRoute(route, valueHiding([route.runs], ran));
    expect(ran).toContain(route.runs);
  });

  it.each(TABLE)("$code runs nothing on a copy made by copyAsData", async (route) => {
    const ran = [];
    const copy = copyAsData(valueHiding([route.runs], ran));
    ran.length = 0;
    if (copy.kind === "just") {
      await runRoute(route, copy.value);
    }
    expect(ran).toEqual([]);
  });

  it("the copy is made of some values and refused of others, so both cases are tried", () => {
    const kinds = TABLE.map(({ runs }) => copyAsData(valueHiding([runs], [])).kind);
    expect(new Set(kinds)).toEqual(new Set(["just", "nothing"]));
  });
});
