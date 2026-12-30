import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkDirectoryDirection } from "./direction.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

describe("fsd/direction.mjs", () => {
  it("detects circular module and directory runtime dependencies", () => {
    const a = parse("src/a/x.ts", 'import { y } from "../b/y"; export const x = y;');
    const b = parse("src/b/y.ts", 'import { x } from "../a/x"; export const y = x;');
    expect(checkDirectoryDirection([a, b]).length).toBeGreaterThan(0);
  });

  it("finds a dependency cycle between the top-level directories of src", () => {
    const errors = checkDirectoryDirection([
      parse("src/aaa/one.ts", 'import { two } from "../bbb/two"; export const one = two;'),
      parse("src/bbb/two.ts", 'import { one } from "../aaa/one"; export const two = one;'),
    ]);
    expect(errors.some((error) => error.startsWith("src/: circular runtime dependency"))).toBe(
      true,
    );
  });

  it("counts export * as a dependency", () => {
    const errors = checkDirectoryDirection([
      parse("src/aaa/one.ts", 'export * from "../bbb/two";'),
      parse("src/bbb/two.ts", 'export * from "../aaa/one";'),
    ]);
    expect(errors.some((error) => error.includes("circular"))).toBe(true);
  });
});
