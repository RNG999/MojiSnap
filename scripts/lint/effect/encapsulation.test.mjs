import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkFreerEncapsulation } from "./encapsulation.mjs";

describe("effect/encapsulation.mjs", () => {
  it("catches raw Freer tags and .unpack, allows combinators", () => {
    const badTag = parseModule("src/entities/x/model/a.ts", 'const e = { tag: "impure", op: 1 };');
    const badCont = parseModule("src/entities/x/model/b.ts", "const next = step.unpack(() => 1);");
    const good = parseModule("src/entities/x/model/c.ts", 'const e = perform({ kind: "Ping" });');

    expect(checkFreerEncapsulation([badTag]).length).toBeGreaterThan(0);
    expect(checkFreerEncapsulation([badCont]).length).toBeGreaterThan(0);
    const badSegments = parseModule(
      "src/entities/x/model/d.ts",
      "const longer = call.continuedBy(more);",
    );
    const badStarted = parseModule("src/entities/x/model/e.ts", "const on = program.started();");
    expect(checkFreerEncapsulation([badStarted])).toEqual([
      expect.stringContaining('".started" is forbidden'),
    ]);
    expect(checkFreerEncapsulation([badSegments])).toEqual([
      expect.stringContaining('".continuedBy" is forbidden'),
    ]);
    expect(checkFreerEncapsulation([good])).toEqual([]);
  });

  it("reports the deferred tag too", () => {
    const code = 'const e = { tag: "deferred", started: () => e };';
    const errors = checkFreerEncapsulation([parseModule("src/entities/x/model/a.ts", code)]);
    expect(errors).toEqual([expect.stringContaining('tag "deferred"')]);
  });

  it("reports the pure tag too", () => {
    const code = 'const e = { tag: "pure", value: 1 };';
    const errors = checkFreerEncapsulation([parseModule("src/entities/x/model/a.ts", code)]);
    expect(
      errors.some((error) => error.includes('tag "pure"')),
      `${code} -> ${errors}`,
    ).toBe(true);
  });
});
