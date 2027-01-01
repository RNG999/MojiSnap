/-! What code of the pure layer can be written. -/

namespace Authority

/-- Terms of the pure layer. Variables are de Bruijn indices. -/
inductive Term where
  /-- A reference to a variable, counted from the innermost binder. -/
  | reference : Nat → Term
  /-- A number written in the code. -/
  | number : Nat → Term
  /-- Ambient authority: a capability named in the code itself (a global, an impure import). -/
  | ambientCapability : Nat → Term
  /-- A function of one argument. -/
  | function : Term → Term
  /-- Applying a function to an argument. -/
  | apply : Term → Term → Term
  /-- A pair. -/
  | pair : Term → Term → Term
  /-- The first part of a pair. -/
  | first : Term → Term
  /-- The second part of a pair. -/
  | second : Term → Term
  /-- Calling a capability directly. -/
  | callCapability : Term → Term → Term
  /-- Handing an operation to the handler and going on with its outcome. -/
  | perform : Term → Term

/-- The code names no capability. -/
def Term.NamesNoCapability : Term → Prop
  | .reference _ => True
  | .number _ => True
  | .ambientCapability _ => False
  | .function body => body.NamesNoCapability
  | .apply callee argument => callee.NamesNoCapability ∧ argument.NamesNoCapability
  | .pair left right => left.NamesNoCapability ∧ right.NamesNoCapability
  | .first whole => whole.NamesNoCapability
  | .second whole => whole.NamesNoCapability
  | .callCapability target argument => target.NamesNoCapability ∧ argument.NamesNoCapability
  | .perform operation => operation.NamesNoCapability

end Authority
