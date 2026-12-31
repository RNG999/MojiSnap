import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkContentEntrypointBoundary } from "./entrypoint.mjs";

describe("checkContentEntrypointBoundary", () => {
  it("forbids direct focus/blur and e.key branching in content entrypoint", () => {
    const badFocus = parseModule("src/app/entrypoints/content/index.tsx", "input.focus();");
    const badBlur = parseModule("src/app/entrypoints/content/index.tsx", "el.blur();");
    const badKey = parseModule(
      "src/app/entrypoints/content/index.tsx",
      'if (e.key === "Escape") { run(); }',
    );
    const otherFile = parseModule("src/app/api/content/interpreter.ts", "input.focus();");

    expect(checkContentEntrypointBoundary([badFocus]).some((e) => e.includes(".focus()"))).toBe(
      true,
    );
    expect(checkContentEntrypointBoundary([badBlur]).some((e) => e.includes(".blur()"))).toBe(true);
    expect(checkContentEntrypointBoundary([badKey]).some((e) => e.includes("keyboard key"))).toBe(
      true,
    );
    expect(checkContentEntrypointBoundary([otherFile])).toEqual([]);
  });
});
