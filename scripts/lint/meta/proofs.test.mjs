import { describe, expect, it } from "vitest";
import { checkProofSources, checkProofs, checkToolchain } from "./proofs.mjs";

const library = (args, header = "@[default_target]\nlean_lib Authority") =>
  `import Lake\nopen Lake DSL\n\npackage proofs\n\n${header} where\n  moreLeanArgs := #[${args}]\n`;
const PACKAGE = library('"-Dlinter.all=true", "-DwarningAsError=true"');
const RULES = new Set(["effect/purity", "algebra/casts"]);
const ROOT = {
  rel: "Authority.lean",
  code: "import Authority.Safety\nimport Authority.AxiomsUsed\n",
};
const AXIOMS = {
  rel: "Authority/AxiomsUsed.lean",
  code: "/-- info: … -/\n#guard_msgs in\n#print axioms Authority.safe\n",
};
const proof = (code) => ({ rel: "Authority/Safety.lean", code });
const named = (text) => [ROOT, AXIOMS, proof(`/-! ${text} -/\ntheorem safe : True := trivial\n`)];
const errorsOf = (sources, packageCode = PACKAGE) => checkProofSources(sources, packageCode, RULES);
const READ = "{{ read_file(path=config_root ~ '/scripts/lint/proofs/lean-toolchain') | trim }}";
const tools = (version) => `[tools]
lean = "${version}"
node = "26"
`;

describe("meta/proofs.mjs", () => {
  it("the proofs in this repository pass", () => {
    expect(checkProofs()).toEqual([]);
  });

  it("accepts a theorem whose axioms are guarded", () => {
    expect(errorsOf([ROOT, AXIOMS, proof("theorem safe : True := trivial\n")])).toEqual([]);
  });

  it("rejects a theorem that no axiom check lists", () => {
    for (const code of [
      "theorem other : True := trivial\n",
      "  theorem Deep.other : True := trivial\n",
    ]) {
      expect(errorsOf([ROOT, AXIOMS, proof(code)]), code).toEqual([
        expect.stringContaining("is not in an AxiomsUsed module"),
      ]);
    }
  });

  it("rejects an axiom check that nothing guards", () => {
    const unguarded = { ...AXIOMS, code: "#print axioms Authority.safe\n" };
    expect(errorsOf([ROOT, unguarded, proof("theorem safe : True := trivial\n")])).toEqual([
      expect.stringContaining('"#print axioms Authority.safe" checks nothing by itself'),
    ]);
  });

  it("rejects a module the root does not import", () => {
    const root = { ...ROOT, code: "import Authority.AxiomsUsed\n" };
    expect(errorsOf([root, AXIOMS, proof("theorem safe : True := trivial\n")])).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: Authority.lean does not import Authority.Safety, so it is never checked",
    ]);
  });

  it("rejects a root the package does not build by default", () => {
    const sources = [ROOT, AXIOMS, proof("theorem safe : True := trivial\n")];
    for (const packageCode of [
      library('"-Dlinter.all=true", "-DwarningAsError=true"', "lean_lib Authority"),
      "import Lake\nopen Lake DSL\n\npackage proofs\n",
    ]) {
      expect(errorsOf(sources, packageCode)).toEqual([
        expect.stringContaining("lakefile.lean does not build Authority by default"),
      ]);
    }
  });

  it("rejects switching an option inside a proof", () => {
    const code = "set_option linter.all false in\ntheorem safe : True := trivial\n";
    expect(errorsOf([ROOT, AXIOMS, proof(code)])).toEqual([
      expect.stringContaining("set_option is forbidden in a proof"),
    ]);
  });

  it("rejects a library built without the checks", () => {
    const sources = [ROOT, AXIOMS, proof("theorem safe : True := trivial\n")];
    for (const [args, missing] of [
      ['"-DwarningAsError=true"', "-Dlinter.all=true"],
      ['"-Dlinter.all=true"', "-DwarningAsError=true"],
    ]) {
      expect(errorsOf(sources, library(args))).toEqual([
        `scripts/lint/proofs/lakefile.lean: library Authority must pass ${missing} in moreLeanArgs`,
      ]);
    }
  });

  it("rejects a rule that does not exist, and leaves other paths alone", () => {
    expect(
      errorsOf(named("effect/purity and algebra/casts, read/write, src/effect/gone.ts")),
    ).toEqual([]);
    expect(errorsOf(named("effect/gone"))).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: names the rule effect/gone, which does not exist",
    ]);
  });

  it("has the Lean that is installed read from what the proofs ask for", () => {
    expect(checkToolchain("leanprover/lean4:v4.36.0\n", tools(READ))).toEqual([]);
    expect(checkToolchain("leanprover/lean4:v4.36.0\n", tools("4.36.0"))).toEqual([
      expect.stringContaining("must be read from scripts/lint/proofs/lean-toolchain"),
    ]);
    expect(checkToolchain("leanprover/lean4:v4.36.0\n", '[tools]\nnode = "26"\n')).toEqual([
      expect.stringContaining("found no lean"),
    ]);
    expect(checkToolchain("stable\n", tools(READ))).toEqual([
      expect.stringContaining("must be one line of the form leanprover/lean4:v<version>"),
    ]);
  });
});
