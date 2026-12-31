/-
A small core of mojisnap's pure layer, to find out what "the pure layer has no
authority of its own" rests on.

Shape of the statement: Maffeis, Mitchell, Taly, "Object Capabilities and Isolation
of Untrusted JavaScript" (IEEE S&P 2010), Definition 5 (the actions of a term are
bounded by its authority) and Proposition 1 (a term only connects capabilities it
reaches). This file is the special case with no heap: a term that holds no
capability performs no action and returns no capability.

Which rule stands for which assumption of `pure_layer_has_no_authority`:

* `hcode`   (the code names no capability)     effect/purity, effect/boundary
* `henv`    (what the code is given is clean)  effect/signature, on the declared types
* `hanswer` (the handler's answers are clean)  effect/signature, on the declared types

The rules read declared types, the assumptions are about values. A value can hold more
than its type declares (`capability_in_an_extra_field_acts`), so the pure layer must
also have no way to call what it was handed as data: algebra/casts and effect/callable.

Not in this model: mutable state, exceptions, time, and the events a view is handed.

Checked with Lean 4.36.0, no other library: `lean scripts/lint/effect/Authority.lean`.
-/

/-- Terms of the pure layer. Variables are de Bruijn indices. -/
inductive Tm where
  | var : Nat → Tm
  | lit : Nat → Tm
  /-- Ambient authority: a capability named in the code itself (a global, an impure import). -/
  | capLit : Nat → Tm
  | lam : Tm → Tm
  | app : Tm → Tm → Tm
  | pair : Tm → Tm → Tm
  | fst : Tm → Tm
  | snd : Tm → Tm
  /-- Calling a capability directly. -/
  | invoke : Tm → Tm → Tm
  /-- Handing an operation to the handler and going on with its answer. -/
  | perform : Tm → Tm

mutual
  inductive Val where
    | num : Nat → Val
    | cap : Nat → Val
    | pair : Val → Val → Val
    | clos : Env → Tm → Val
  inductive Env where
    | nil : Env
    | cons : Val → Env → Env
end

def Env.get : Env → Nat → Option Val
  | .nil, _ => none
  | .cons v _, 0 => some v
  | .cons _ rest, n + 1 => rest.get n

/-- What the outside world sees happen. -/
inductive Ev where
  /-- A capability was called by the pure layer itself. -/
  | direct : Nat → Val → Ev
  /-- An operation reached the handler. -/
  | handled : Val → Ev

/-- The code names no capability. -/
def NoCap : Tm → Prop
  | .var _ => True
  | .lit _ => True
  | .capLit _ => False
  | .lam b => NoCap b
  | .app f a => NoCap f ∧ NoCap a
  | .pair a b => NoCap a ∧ NoCap b
  | .fst e => NoCap e
  | .snd e => NoCap e
  | .invoke c a => NoCap c ∧ NoCap a
  | .perform op => NoCap op

mutual
  /-- No capability can be reached from the value. A function is clean when its code names
  no capability and everything it closed over is clean. -/
  inductive CleanV : Val → Prop where
    | num : CleanV (.num n)
    | pair : CleanV a → CleanV b → CleanV (.pair a b)
    | clos : CleanE env → NoCap body → CleanV (.clos env body)
  inductive CleanE : Env → Prop where
    | nil : CleanE .nil
    | cons : CleanV v → CleanE rest → CleanE (.cons v rest)
end

/-- Evaluation. `answer` is the handler, `world` is what calling a capability returns. -/
inductive Eval (answer : Val → Val) (world : Nat → Val → Val) :
    Env → Tm → Val → List Ev → Prop where
  | var : env.get x = some v → Eval answer world env (.var x) v []
  | lit : Eval answer world env (.lit n) (.num n) []
  | capLit : Eval answer world env (.capLit c) (.cap c) []
  | lam : Eval answer world env (.lam b) (.clos env b) []
  | app :
      Eval answer world env f (.clos cenv b) t1 →
      Eval answer world env a va t2 →
      Eval answer world (.cons va cenv) b v t3 →
      Eval answer world env (.app f a) v (t1 ++ t2 ++ t3)
  | pair :
      Eval answer world env a va t1 →
      Eval answer world env b vb t2 →
      Eval answer world env (.pair a b) (.pair va vb) (t1 ++ t2)
  | fst : Eval answer world env e (.pair va vb) t → Eval answer world env (.fst e) va t
  | snd : Eval answer world env e (.pair va vb) t → Eval answer world env (.snd e) vb t
  | invoke :
      Eval answer world env c (.cap k) t1 →
      Eval answer world env a va t2 →
      Eval answer world env (.invoke c a) (world k va) (t1 ++ t2 ++ [.direct k va])
  | perform :
      Eval answer world env op vo t →
      Eval answer world env (.perform op) (answer vo) (t ++ [.handled vo])

/-- Everything that happened went through the handler, and what it was handed is clean. -/
def OnlyHandled (tr : List Ev) : Prop :=
  ∀ ev, ev ∈ tr → ∃ op, ev = .handled op ∧ CleanV op

theorem OnlyHandled.nil : OnlyHandled [] := by
  intro ev h; cases h

theorem OnlyHandled.append (h1 : OnlyHandled t1) (h2 : OnlyHandled t2) :
    OnlyHandled (t1 ++ t2) := by
  intro ev h
  rcases List.mem_append.mp h with h | h
  · exact h1 ev h
  · exact h2 ev h

theorem CleanE.get : ∀ {env : Env} {x : Nat} {v : Val},
    CleanE env → env.get x = some v → CleanV v
  | .nil, _, _, _, hget => by simp [Env.get] at hget
  | .cons _ _, 0, _, .cons hv _, hget => by
    simp [Env.get] at hget
    exact hget ▸ hv
  | .cons _ _, _ + 1, _, .cons _ hrest, hget =>
    CleanE.get hrest (by simpa [Env.get] using hget)

/--
The pure layer has no authority of its own.

Assumptions, each of which the counterexamples below show to be needed:
* `henv`    what the code is given (model, message) is clean;
* `hcode`   the code names no capability;
* `hanswer` the handler answers a clean operation with a clean value.
-/
theorem pure_layer_has_no_authority
    {answer : Val → Val} {world : Nat → Val → Val}
    (hanswer : ∀ op, CleanV op → CleanV (answer op))
    (henv : CleanE env) (hcode : NoCap e)
    (heval : Eval answer world env e v tr) :
    CleanV v ∧ OnlyHandled tr := by
  induction heval with
  | var hget => exact ⟨henv.get hget, .nil⟩
  | lit => exact ⟨.num, .nil⟩
  | capLit => exact absurd hcode (by simp [NoCap])
  | lam => exact ⟨.clos henv hcode, .nil⟩
  | app _ _ _ ihf iha ihb =>
    obtain ⟨hf, ha⟩ := hcode
    obtain ⟨hclos, htf⟩ := ihf henv hf
    obtain ⟨hva, hta⟩ := iha henv ha
    cases hclos with
    | clos hcenv hbody =>
      obtain ⟨hv, htb⟩ := ihb (.cons hva hcenv) hbody
      exact ⟨hv, (htf.append hta).append htb⟩
  | pair _ _ iha ihb =>
    obtain ⟨ha, hb⟩ := hcode
    obtain ⟨hva, hta⟩ := iha henv ha
    obtain ⟨hvb, htb⟩ := ihb henv hb
    exact ⟨.pair hva hvb, hta.append htb⟩
  | fst _ ih =>
    obtain ⟨hp, ht⟩ := ih henv hcode
    cases hp with
    | pair ha _ => exact ⟨ha, ht⟩
  | snd _ ih =>
    obtain ⟨hp, ht⟩ := ih henv hcode
    cases hp with
    | pair _ hb => exact ⟨hb, ht⟩
  | invoke _ _ ihc _ =>
    obtain ⟨hc, _⟩ := hcode
    obtain ⟨hcap, _⟩ := ihc henv hc
    cases hcap
  | perform _ ih =>
    obtain ⟨hop, ht⟩ := ih henv hcode
    refine ⟨hanswer _ hop, ht.append ?_⟩
    intro ev hev
    simp at hev
    exact ⟨_, hev, hop⟩

/-- A function the pure layer makes and hands over as part of an operation is clean:
it gives the handler no authority the handler did not have. -/
theorem operations_made_by_pure_code_are_clean
    {answer : Val → Val} {world : Nat → Val → Val}
    (hanswer : ∀ op, CleanV op → CleanV (answer op))
    (henv : CleanE env) (hcode : NoCap e)
    (heval : Eval answer world env e v tr) :
    ∀ op, Ev.handled op ∈ tr → CleanV op := by
  intro op hmem
  obtain ⟨op', heq, hclean⟩ := (pure_layer_has_no_authority hanswer henv hcode heval).2 _ hmem
  cases heq
  exact hclean

/-! ## Each assumption is needed -/

def idAnswer : Val → Val := fun v => v
def noWorld : Nat → Val → Val := fun _ _ => .num 0

/-- Without `hcode`: code that names a capability calls it. -/
theorem ambient_authority_acts :
    Eval idAnswer noWorld .nil (.invoke (.capLit 7) (.lit 1)) (.num 0)
      [.direct 7 (.num 1)] :=
  .invoke .capLit .lit

/-- Without `henv`: a message that carries a capability lets the code call it. -/
theorem capability_in_a_message_acts :
    Eval idAnswer noWorld (.cons (.cap 7) .nil) (.invoke (.var 0) (.lit 1)) (.num 0)
      [.direct 7 (.num 1)] :=
  .invoke (.var rfl) .lit

/-- An answer with a capability in a field the code was not told about. -/
def extraField : Val → Val := fun _ => .pair (.num 5) (.cap 7)

/-- Without `hanswer`: the code reaches the capability by reading the field. -/
theorem capability_in_an_extra_field_acts :
    Eval extraField noWorld .nil
      (.invoke (.snd (.perform (.lit 0))) (.lit 1)) (.num 0)
      [.handled (.num 0), .direct 7 (.num 1)] := by
  have asked : Eval extraField noWorld .nil (.perform (.lit 0))
      (.pair (.num 5) (.cap 7)) [.handled (.num 0)] :=
    Eval.perform (answer := extraField) (vo := .num 0) .lit
  exact Eval.invoke (.snd asked) .lit

/-- An answer that is a function which closed over a capability. -/
def closedOver : Val → Val :=
  fun _ => .clos (.cons (.cap 7) .nil) (.invoke (.var 1) (.var 0))

/-- Without `hanswer`: the code only applies the function, and the capability is called. -/
theorem function_in_an_answer_acts :
    Eval closedOver noWorld .nil
      (.app (.perform (.lit 0)) (.lit 1)) (.num 0)
      [.handled (.num 0), .direct 7 (.num 1)] := by
  have asked : Eval closedOver noWorld .nil (.perform (.lit 0))
      (.clos (.cons (.cap 7) .nil) (.invoke (.var 1) (.var 0))) [.handled (.num 0)] :=
    Eval.perform (answer := closedOver) (vo := .num 0) .lit
  have called : Eval closedOver noWorld (.cons (.num 1) (.cons (.cap 7) .nil))
      (.invoke (.var 1) (.var 0)) (.num 0) [.direct 7 (.num 1)] :=
    Eval.invoke (.var rfl) (.var rfl)
  exact Eval.app asked .lit called

#print axioms pure_layer_has_no_authority
#print axioms operations_made_by_pure_code_are_clean
#print axioms capability_in_an_extra_field_acts
#print axioms function_in_an_answer_acts
