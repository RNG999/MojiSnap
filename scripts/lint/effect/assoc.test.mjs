import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkRightAssocFlatMap } from "./assoc.mjs";

const check = (code) => checkRightAssocFlatMap([parseModule("src/entities/x/model/a.ts", code)]);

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

  it("forbids handing bind on, where the nesting of its calls could not be seen", () => {
    const imported = 'import { bind } from "../../../shared/model"; ';
    expect(check(`${imported}const r = steps.reduce(bind, m);`)).toHaveLength(1);
    expect(check(`${imported}const r = bind.call(undefined, m, f);`)).toHaveLength(1);
    expect(check(`${imported}const r = bind(m, f);`)).toEqual([]);
    expect(check("function bind(m, f) {} const r = steps.reduce(bind, m);")).toEqual([]);
  });
});
