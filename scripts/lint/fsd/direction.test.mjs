import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkDirectoryDirection } from "./direction.mjs";

const errorsWithBackEdge = (statement) =>
  checkDirectoryDirection([
    parseModule("src/aaa/one.ts", 'import { two } from "../bbb/two"; export const one = two;'),
    parseModule("src/bbb/two.ts", "export const two = 2;"),
    parseModule("src/bbb/three.ts", statement),
    parseModule("src/aaa/four.ts", "export interface Four { readonly n: number }"),
  ]);

describe("fsd/direction.mjs", () => {
  it("detects circular module and directory runtime dependencies", () => {
    const a = parseModule("src/a/x.ts", 'import { y } from "../b/y"; export const x = y;');
    const b = parseModule("src/b/y.ts", 'import { x } from "../a/x"; export const y = x;');
    expect(checkDirectoryDirection([a, b]).length).toBeGreaterThan(0);
  });

  it("finds a dependency cycle between the top-level directories of src", () => {
    const errors = checkDirectoryDirection([
      parseModule("src/aaa/one.ts", 'import { two } from "../bbb/two"; export const one = two;'),
      parseModule("src/bbb/two.ts", 'import { one } from "../aaa/one"; export const two = one;'),
    ]);
    expect(errors.some((error) => error.startsWith("src/: circular runtime dependency"))).toBe(
      true,
    );
  });

  it("counts export * as a dependency", () => {
    const errors = checkDirectoryDirection([
      parseModule("src/aaa/one.ts", 'export * from "../bbb/two";'),
      parseModule("src/bbb/two.ts", 'export * from "../aaa/one";'),
    ]);
    expect(errors.some((error) => error.includes("circular"))).toBe(true);
  });

  it("finds a cycle between the children of a nested directory", () => {
    const errors = checkDirectoryDirection([
      parseModule(
        "src/app/aaa/one.ts",
        'import { two } from "../bbb/two"; export const one = two;',
      ),
      parseModule("src/app/bbb/two.ts", "export const two = 2;"),
      parseModule(
        "src/app/bbb/three.ts",
        'import { four } from "../aaa/four"; export const three = four;',
      ),
      parseModule("src/app/aaa/four.ts", "export const four = 4;"),
    ]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(/^src\/app\/: circular runtime dependency between children/u);
  });

  it("does not count a type-only import or re-export as a runtime dependency", () => {
    expect(
      errorsWithBackEdge('import type { Four } from "../aaa/four"; export type Three = Four;'),
    ).toEqual([]);
    expect(errorsWithBackEdge('export type { Four } from "../aaa/four";')).toEqual([]);
    expect(errorsWithBackEdge('export { Four } from "../aaa/four";')).toHaveLength(1);
  });
});
