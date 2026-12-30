import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkAwaitedProperties } from "./unawaited.mjs";

function parseFixture(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  return { rel, program };
}

const checkAwaited = (code) =>
  checkAwaitedProperties([parseFixture("src/shared/lib/a.pbt.ts", code)]);

describe("test/unawaited.mjs", () => {
  it("rejects fast-check assertions whose promise is dropped, allows awaited ones", () => {
    for (const code of [
      'import * as fc from "fast-check"; it("x", () => { fc.assert(p); });',
      'import fc from "fast-check"; it("x", async () => { void fc.assert(p); });',
      'import { assert } from "fast-check"; it("x", () => { assert(p); });',
      'import { assert as holds } from "fast-check"; it("x", () => { holds(p); });',
      'import * as fc from "fast-check"; it("x", () => { fc["assert"](p); });',
    ]) {
      expect(checkAwaited(code), code).toHaveLength(1);
    }
    expect(
      checkAwaited(
        'import * as fc from "fast-check"; it("x", async () => { await fc.assert(p); });',
      ),
    ).toEqual([]);
    expect(checkAwaited('import { assert } from "./own"; assert(p);')).toEqual([]);
  });
});
