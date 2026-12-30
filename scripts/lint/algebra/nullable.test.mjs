import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";
import { checkNoNullable } from "./nullable.mjs";

function parse(rel, code) {
  return { rel, program: parseSync(rel, code, { sourceType: "module" }).program };
}

const optionalErrors = (code) =>
  checkNoNullable([parse("src/entities/x/model/a.tsx", code)]).filter((error) =>
    error.includes("optional"),
  );

describe("algebra/nullable.mjs", () => {
  it("catches a nullable union", () => {
    expect(checkNoNullable([parse("src/a.ts", "type T = string | null;")]).length).toBe(1);
  });

  it("reports a nullable inside a return type", () => {
    const code = "const f = (): Promise<A | undefined> => g();";
    const errors = checkNoNullable([parse("src/entities/x/model/a.ts", code)]);
    expect(
      errors.some((error) => error.includes("return type")),
      `${code} -> ${errors}`,
    ).toBe(true);
  });

  it("rejects optional properties that nothing gives a default value", () => {
    for (const code of [
      "interface A { readonly meta?: string }",
      "type A = { readonly meta?: string };",
      "function f(params: { readonly meta?: string }) { return params; }",
      "type Cmd = { kind: 'a' } | { kind: 'b'; delayMs?: number };",
      "interface A { run?(): void }",
      // A default for another key, or in a parameter of another type, does not count.
      "interface P { a?: number; b?: number }\nfunction f({ a = 1, b }: P) { return [a, b]; }",
      "interface P { a?: number }\ninterface Q { a?: number }\nfunction f({ a = 1 }: P) { return a; }",
      "interface P { a?: number }\nfunction f(p: P) { const { a = 1 } = p; return a; }",
    ]) {
      const errors = optionalErrors(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain("has no default value");
    }
  });

  it("allows an optional property that a destructured parameter gives a default", () => {
    for (const code of [
      "interface P { readonly size?: number; readonly label: string }\nfunction C({ size = 16, label }: P) { return [size, label]; }",
      "type P = { readonly size?: number };\nconst C = ({ size = 16 }: P) => size;",
      "function f({ meta = '' }: { readonly meta?: string }) { return meta; }",
      'interface P { readonly "aria-hidden"?: boolean }\nfunction C({ "aria-hidden": hidden = true }: P) { return hidden; }',
    ]) {
      expect(optionalErrors(code), code).toEqual([]);
    }
  });

  it("rejects optional parameters and allows default values", () => {
    for (const code of [
      "function f(a?: number) { return a; }",
      "const f = (a: number, b?: string) => [a, b];",
      "type F = (a?: number) => void;",
    ]) {
      const errors = optionalErrors(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain("optional parameter");
    }
    expect(optionalErrors("function f(a = 1, b: string = '') { return [a, b]; }")).toEqual([]);
  });

  it("does not mistake optional chaining and optional calls for optional declarations", () => {
    expect(optionalErrors("const v = a?.b; a?.(); const w = a?.[0];")).toEqual([]);
  });
});
