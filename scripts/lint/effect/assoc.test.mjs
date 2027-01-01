import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkRightAssocFlatMap } from "./assoc.mjs";

describe("effect/assoc.mjs", () => {
  it("forbids left-associated bind(bind(...), ...) nesting", () => {
    const bad = parseModule("src/entities/x/model/a.ts", "const r = bind(bind(m, f), g);");
    const good = parseModule(
      "src/entities/x/model/b.ts",
      "const r = bind(m, (x) => bind(f(x), g));",
    );
    expect(checkRightAssocFlatMap([bad]).length).toBe(1);
    expect(checkRightAssocFlatMap([good])).toEqual([]);
  });
});
