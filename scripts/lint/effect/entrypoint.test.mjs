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
      'window.addEventListener("keydown", (e) => keydownToMsg(state, e.key, false)); document.body.append(host);',
    );
    const otherFile = parseFixture("src/app/api/content/interpreter.ts", "input.focus();");

    expect(checkContentEntrypointBoundary([badFocus]).some((e) => e.includes(".focus()"))).toBe(
      true,
    );
    expect(checkContentEntrypointBoundary([badBlur]).some((e) => e.includes(".blur()"))).toBe(true);
    expect(checkContentEntrypointBoundary([badKey]).some((e) => e.includes("keyboard key"))).toBe(
      true,
    );
    expect(checkContentEntrypointBoundary([okWiring, otherFile])).toEqual([]);
  });

  it("forbids direct window/document access in View layers including ContentApp", () => {
    const badWin = parseFixture(
      "src/widgets/clipboard/ui/Bad.tsx",
      'window.addEventListener("keydown", () => {});',
    );
    const badDoc = parseFixture(
      "src/shared/ui/components/Bad.tsx",
      'document.addEventListener("click", () => {});',
    );
    const badApp = parseFixture(
      "src/app/entrypoints/content/ContentApp.tsx",
      "const h = window.innerHeight;",
    );
    const okEntry = parseFixture(
      "src/app/entrypoints/content/index.tsx",
      'window.addEventListener("keydown", () => {}); document.body.append(host);',
    );
    expect(checkContentEntrypointBoundary([badWin]).length).toBe(1);
    expect(checkContentEntrypointBoundary([badDoc]).length).toBe(1);
    expect(checkContentEntrypointBoundary([badApp]).length).toBe(1);
    expect(checkContentEntrypointBoundary([okEntry])).toEqual([]);
  });
});
