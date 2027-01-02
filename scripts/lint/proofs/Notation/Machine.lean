/-! A block of do-notation as a machine, and the tree it unfolds to. -/

namespace Notation

/-- One step of a block: it returns, or it yields a program and goes on with the outcome. -/
inductive Step (A E O S : Type) where
  /-- The block has returned. -/
  | returned (value : A)
  /-- The block has yielded `program`, and `next` is where each outcome takes it. -/
  | yielded (program : E) (next : O → S)

/-- What can be seen of a block down to a depth: the programs it yields, by the outcomes. -/
inductive Seen (A E O : Type) where
  /-- The block returned. -/
  | returned (value : A)
  /-- The block yielded `program`. -/
  | yielded (program : E) (next : O → Seen A E O)
  /-- The depth ran out. -/
  | cut

variable {A E O S T : Type}

/-- What is seen of the machine `step` from a state, down to a depth. -/
def unfold (step : S → Step A E O S) : Nat → S → Seen A E O
  | 0, _ => .cut
  | depth + 1, state =>
    match step state with
    | .returned value => .returned value
    | .yielded program next => .yielded program (fun outcome => unfold step depth (next outcome))

/-- Related states step alike: both return the same, or both yield the same and stay related. -/
def StepsAlike (stepS : S → Step A E O S) (stepT : T → Step A E O T) (related : S → T → Prop)
    (s : S) (t : T) : Prop :=
  match stepS s, stepT t with
  | .returned a, .returned b => a = b
  | .yielded e next, .yielded f next' => e = f ∧ ∀ outcome, related (next outcome) (next' outcome)
  | _, _ => False

/-- What is seen of a block does not depend on how the machine holds its place: two machines
whose related states step alike unfold to the same thing. -/
theorem unfold_eq_of_steps_alike (stepS : S → Step A E O S) (stepT : T → Step A E O T)
    (related : S → T → Prop) (alike : ∀ s t, related s t → StepsAlike stepS stepT related s t) :
    ∀ depth s t, related s t → unfold stepS depth s = unfold stepT depth t := by
  intro depth
  induction depth with
  | zero => intro s t _; rfl
  | succ depth ih =>
    intro s t r
    have h := alike s t r
    unfold StepsAlike at h
    unfold unfold
    cases hs : stepS s with
    | returned a =>
      cases ht : stepT t with
      | returned b => rw [hs, ht] at h; simp [h]
      | yielded f next' => rw [hs, ht] at h; exact h.elim
    | yielded e next =>
      cases ht : stepT t with
      | returned b => rw [hs, ht] at h; exact h.elim
      | yielded f next' =>
        rw [hs, ht] at h
        obtain ⟨same, rest⟩ := h
        simp only [same, Seen.yielded.injEq, true_and]
        funext outcome
        exact ih _ _ (rest outcome)

end Notation
