import Lake
open Lake DSL

package proofs

@[default_target]
lean_lib Authority where
  moreLeanArgs := #["-Dlinter.all=true", "-DwarningAsError=true"]

@[default_target]
lean_lib Notation where
  moreLeanArgs := #["-Dlinter.all=true", "-DwarningAsError=true"]

@[default_target]
lean_lib Continuation where
  moreLeanArgs := #["-Dlinter.all=true", "-DwarningAsError=true"]

/-- Prints the runs that the real interpreter is held to. -/
lean_exe conformance where
  root := `Authority.Conformance
