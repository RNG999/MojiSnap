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
const CODE = { "src/shared/api/run.ts": "export async function run(): Promise<void> {}\n" };
const errorsOf = (sources, packageCode = PACKAGE) =>
  checkProofSources(sources, packageCode, RULES, (rel) => CODE[rel]);
const ASSUMING = `theorem safe
    {handler : Value → Value}
    (outcomesAreData : ∀ operation, (handler operation).IsData)
    (run : Evaluates handler term value) :
    value.IsData := by
  exact sorry
`;
const grounding = (bullets, theorem = "Authority.safe") => [
  ROOT,
  AXIOMS,
  proof(
    `/-!\nWhat makes each assumption of \`${theorem}\` true of the code:\n\n${bullets}\nMore.\n-/\n${ASSUMING}`,
  ),
];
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
      errorsOf(named("effect/purity and algebra/casts, read/write, lib/effect/gone.ts")),
    ).toEqual([]);
    expect(errorsOf(named("effect/gone"))).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: names the rule effect/gone, which does not exist",
    ]);
  });

  it("accepts a comment that says what makes each named hypothesis true of the code", () => {
    const bullets =
      "* `outcomesAreData`  the interpreter\n                     copies\n* `run`  trust\n";
    expect(errorsOf(grounding(bullets))).toEqual([]);
  });

  it("rejects such a comment that leaves a hypothesis out, names none, or names no theorem", () => {
    expect(errorsOf(grounding("* `outcomesAreData`  the interpreter\n"))).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: says nothing of what makes run, an assumption of safe, true of the code",
    ]);
    expect(
      errorsOf(grounding("* `outcomesAreData`  copies\n* `run`  trust\n* `gone`  nothing\n")),
    ).toEqual(["scripts/lint/proofs/Authority/Safety.lean: gone is not an assumption of safe"]);
    expect(errorsOf(grounding("* `run`  trust\n", "Authority.renamed"))).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: grounds the assumptions of renamed, which is no theorem",
    ]);
  });

  it("rejects a file that does not exist, and a function its file does not declare", () => {
    expect(
      errorsOf(named("`run` of src/shared/api/run.ts, held by src/shared/api/run.ts")),
    ).toEqual([]);
    expect(errorsOf(named("held by src/shared/api/run.test.ts"))).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: names the file src/shared/api/run.test.ts, which does not exist",
    ]);
    expect(errorsOf(named("`walk` of\nsrc/shared/api/run.ts"))).toEqual([
      "scripts/lint/proofs/Authority/Safety.lean: names the function walk of src/shared/api/run.ts, which that file does not declare",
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
