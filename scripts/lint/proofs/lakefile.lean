import Lake
open Lake DSL

package proofs

@[default_target]
lean_lib Authority where
  moreLeanArgs := #["-Dlinter.all=true", "-DwarningAsError=true"]

/-- Prints the runs that the real interpreter is held to (conformance.json). -/
lean_exe conformance where
  root := `Authority.Conformance
