import Lake
open Lake DSL

package proofs

@[default_target]
lean_lib Authority where
  moreLeanArgs := #["-Dlinter.all=true", "-DwarningAsError=true"]
