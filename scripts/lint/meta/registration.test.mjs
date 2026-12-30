import { describe, expect, it } from "vitest";
import { checkRegistrationSources, checkRuleRegistration } from "./registration.mjs";

const rule = (code) => [{ rel: "scripts/lint/style/foo.mjs", code }];
const index = (body) => `import { checkFoo } from "./style/foo.mjs";\n${body}`;
const FOO = "export function checkFoo() { return []; }";

describe("meta/registration.mjs", () => {
  // Runs outside index.mjs, so dropping the meta checks themselves from index.mjs is caught too.
  it("every rule in this repository is registered", () => {
    expect(checkRuleRegistration()).toEqual([]);
  });

  it("accepts a check spread into errors", () => {
    expect(checkRegistrationSources(rule(FOO), index("const errors = [...checkFoo([])];"))).toEqual(
      [],
    );
  });

  it("rejects checks that are missing, only imported, or called without being reported", () => {
    for (const code of [
      "const errors = [];",
      index("const errors = [];"),
      index("checkFoo([]); const errors = [];"),
      index("const errors = [...(false ? checkFoo([]) : [])];"),
      'import { checkFoo } from "./style/other.mjs"; const errors = [...checkFoo([])];',
    ]) {
      const errs = checkRegistrationSources(rule(FOO), code);
      expect(errs).toHaveLength(1);
      expect(errs[0]).toContain("checkFoo() never runs");
    }
  });

  it("accepts a helper check run by a registered one, rejects an unused helper", () => {
    const registered = index("const errors = [...checkFoo()];");
    const used =
      "export function checkPart() { return []; } export function checkFoo() { return checkPart(); }";
    const unused = `export const checkPart = () => []; ${FOO}`;
    expect(checkRegistrationSources(rule(used), registered)).toEqual([]);
    expect(checkRegistrationSources(rule(unused), registered)[0]).toContain(
      "checkPart() never runs",
    );
  });

  it("rejects rule modules exporting no check function", () => {
    const errs = checkRegistrationSources(rule("export default () => [];"), "const errors = [];");
    expect(errs).toHaveLength(1);
    expect(errs[0]).toContain("exports no check* function");
  });
});
