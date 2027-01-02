import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkNoRecursionInGen, checkReplayableGen } from "./replay.mjs";

const errorsIn = (code) => checkReplayableGen([parseModule("src/entities/x/model/a.ts", code)]);

describe("effect/replay.mjs", () => {
  it("accepts a block of const bindings and yield*", () => {
    expect(
      errorsIn("const p = Effect.gen(function* () { const a = yield* ask(); return a + 1; });"),
    ).toEqual([]);
    expect(errorsIn("let n = 0; n += 1; const m = Maybe.gen(function* () { let k = 1; })")).toEqual(
      [],
    );
  });

  it("forbids rebinding inside the block, whatever it targets", () => {
    for (const [body, found] of [
      ["count += 1;", "an assignment"],
      ["seen.total = 1;", "an assignment"],
      ["count++;", "an assignment"],
      ["let a = yield* ask();", "a let declaration"],
      ["var a = 1;", "a var declaration"],
      ["if (ok) { for (let i = 0; ; ) { break; } }", "a let declaration"],
    ]) {
      const errors = errorsIn(`const p = Effect.gen(function* () { ${body} });`);
      expect(errors.length, body).toBeGreaterThan(0);
      expect(errors[0], body).toContain(`${found} inside Effect.gen`);
    }
  });

  it("requires the block to be written in place", () => {
    for (const code of [
      "const p = Effect.gen(block);",
      "const p = Effect.gen(() => iterate());",
      "const p = Effect.gen(function () { return iterate(); });",
    ]) {
      expect(errorsIn(code), code).toEqual([expect.stringContaining("inline function*")]);
    }
  });

  it("forbids a function that yields to itself inside Effect.gen, declared or bound to a const", () => {
    const declared = parseModule(
      "src/features/x/model/a.ts",
      "function loop(n) { return Effect.gen(function* () { const x = yield* step(n); return yield* loop(n - 1); }); }",
    );
    const bound = parseModule(
      "src/features/x/model/b.ts",
      "const loop = (n) => Effect.gen(function* () { return yield* loop(n - 1); });",
    );
    const viaBind = parseModule(
      "src/features/x/model/c.ts",
      "function loop(n) { return bind(step(n), () => loop(n - 1)); }",
    );
    const other = parseModule(
      "src/features/x/model/d.ts",
      "function run(n) { return Effect.gen(function* () { yield loop(n); return yield* step(loop(n)); }); }",
    );
    expect(checkNoRecursionInGen([declared]).length).toBe(1);
    expect(checkNoRecursionInGen([bound]).length).toBe(1);
    expect(checkNoRecursionInGen([viaBind, other])).toEqual([]);
  });

  it("forbids reaching Effect.gen other than by calling it, since its block would go unchecked", () => {
    const imported = 'import { Effect } from "../../../shared/model"; ';
    for (const code of [
      "const p = run(Effect.gen, function* () { let n = 0; });",
      "const p = Effect.gen.call(Effect, function* () { let n = 0; });",
      "const p = Effect[name](function* () { let n = 0; });",
      "const p = build(Effect);",
    ]) {
      const errors = errorsIn(imported + code);
      expect(errors, code).not.toEqual([]);
      expect(
        errors.every((error) => error.includes("must be called as Effect.gen")),
        code,
      ).toBe(true);
    }
    expect(errorsIn(`${imported}const p = Effect.gen(function* () { return 1; });`)).toEqual([]);
    expect(
      errorsIn(`${imported}const p = Effect.pure(1); const known = typeof Effect.gen;`),
    ).toEqual([]);
    expect(errorsIn("function f(Effect) { return run(Effect.gen); }")).toEqual([]);
  });
});
