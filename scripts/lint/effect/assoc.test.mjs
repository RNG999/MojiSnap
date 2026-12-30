import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkRightAssocFlatMap } from "./assoc.mjs";

describe("effect/assoc.mjs", () => {
  it("forbids left-associated flatMap(flatMap(...), ...) nesting", () => {
    const bad = parseModule("src/entities/x/model/a.ts", "const r = flatMap(flatMap(m, f), g);");
    const good = parseModule(
      "src/entities/x/model/b.ts",
      "const r = flatMap(m, (x) => flatMap(f(x), g));",
    );
    expect(checkRightAssocFlatMap([bad]).length).toBe(1);
    expect(checkRightAssocFlatMap([good])).toEqual([]);
  });
});
