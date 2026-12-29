import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkContentEntrypointBoundary } from "./entrypoint.mjs";

function parseFixture(rel, code) {
  return { rel, program: parseSync(rel, code).program };
}

describe("checkContentEntrypointBoundary", () => {
  it("forbids direct focus/blur and e.key branching in content entrypoint", () => {
    const badFocus = parseFixture("src/app/entrypoints/content/index.tsx", "input.focus();");
    const badBlur = parseFixture("src/app/entrypoints/content/index.tsx", "el.blur();");
    const badKey = parseFixture(
      "src/app/entrypoints/content/index.tsx",
      'if (e.key === "Escape") { run(); }',
    );
    const okWiring = parseFixture(
      "src/app/entrypoints/content/index.tsx",
      "const msg = resolveKeydownMsg(state, e.key, false);",
    );
    const otherFile = parseFixture("src/app/api/content/interpreter.ts", "input.focus();");

    expect(checkContentEntrypointBoundary([badFocus]).length).toBe(1);
    expect(checkContentEntrypointBoundary([badBlur]).length).toBe(1);
    expect(checkContentEntrypointBoundary([badKey]).length).toBe(1);
    expect(checkContentEntrypointBoundary([okWiring, otherFile])).toEqual([]);
  });
});
