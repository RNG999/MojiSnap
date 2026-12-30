import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkRightAssocFlatMap } from "./assoc.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("effect/assoc.mjs", () => {
  it("forbids left-associated flatMap(flatMap(...), ...) nesting", () => {
    const bad = parse("src/entities/x/model/a.ts", "const r = flatMap(flatMap(m, f), g);");
    const good = parse(
      "src/entities/x/model/b.ts",
      "const r = flatMap(m, (x) => flatMap(f(x), g));",
    );
    expect(checkRightAssocFlatMap([bad]).length).toBe(1);
    expect(checkRightAssocFlatMap([good])).toEqual([]);
  });
});
