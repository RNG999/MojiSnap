import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkFreerEncapsulation } from "./encapsulation.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("effect/encapsulation.mjs", () => {
  it("catches raw Freer tags and .cont access, allows combinators", () => {
    const badTag = parse("src/entities/x/model/a.ts", 'const e = { tag: "impure", op: 1 };');
    const badCont = parse("src/entities/x/model/b.ts", "const next = step.cont(1);");
    const good = parse("src/entities/x/model/c.ts", 'const e = perform({ kind: "Ping" });');

    expect(checkFreerEncapsulation([badTag]).length).toBeGreaterThan(0);
    expect(checkFreerEncapsulation([badCont]).length).toBeGreaterThan(0);
    expect(checkFreerEncapsulation([good])).toEqual([]);
  });

  it("reports the pure tag too", () => {
    const code = 'const e = { tag: "pure", value: 1 };';
    const errors = checkFreerEncapsulation([parse("src/entities/x/model/a.ts", code)]);
    expect(
      errors.some((error) => error.includes('tag "pure"')),
      `${code} -> ${errors}`,
    ).toBe(true);
  });
});
