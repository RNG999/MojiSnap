import Notation.Machine

/-! Holding one's place in a block by the outcomes so far, and replaying the block to get there. -/

namespace Notation

variable {A E O S : Type}

/-- The state a machine is in after it is given the outcomes in turn, if it yields that long. -/
def feed (step : S → Step A E O S) : S → List O → Option S
  | state, [] => some state
  | state, outcome :: rest =>
    match step state with
    | .returned _ => none
    | .yielded _ next => feed step (next outcome) rest

/-- One more outcome takes the state the outcomes so far lead to where its step says. -/
theorem feed_append (step : S → Step A E O S) (program : E) (next : O → S) (outcome : O) :
    ∀ (history : List O) (start state : S), feed step start history = some state →
      step state = .yielded program next →
      feed step start (history ++ [outcome]) = some (next outcome) := by
  intro history
  induction history with
  | nil =>
    intro start state reached yields
    simp only [feed, Option.some.injEq] at reached
    subst reached
    simp [feed, yields]
  | cons first rest ih =>
    intro start state reached yields
    simp only [feed, List.cons_append] at reached ⊢
    cases hstart : step start with
    | returned value => rw [hstart] at reached; simp at reached
    | yielded p n =>
      rw [hstart] at reached
      exact ih _ _ reached yields

/-- What is seen of a block when its place is held by the outcomes so far, and each step replays
the block from `start` to get there. -/
def unfoldByReplay (step : S → Step A E O S) (start : S) : Nat → List O → Seen A E O
  | 0, _ => .cut
  | depth + 1, history =>
    match feed step start history with
    | none => .cut
    | some state =>
      match step state with
      | .returned value => .returned value
      | .yielded program _ =>
        .yielded program (fun outcome => unfoldByReplay step start depth (history ++ [outcome]))

/-- Replaying a block to a place shows what going on from that place shows. -/
theorem unfoldByReplay_eq_unfold (step : S → Step A E O S) (start : S) :
    ∀ depth history state, feed step start history = some state →
      unfoldByReplay step start depth history = unfold step depth state := by
  intro depth
  induction depth with
  | zero => intro history state _; rfl
  | succ depth ih =>
    intro history state reached
    unfold unfoldByReplay unfold
    rw [reached]
    cases hstep : step state with
    | returned value => simp [hstep]
    | yielded program next =>
      simp only [hstep, Seen.yielded.injEq, true_and]
      funext outcome
      exact ih _ _ (feed_append step program next outcome history start state reached hstep)

/-- A block replayed from its start shows what the block run forward shows. -/
theorem unfoldByReplay_nil_eq_unfold (step : S → Step A E O S) (start : S) (depth : Nat) :
    unfoldByReplay step start depth [] = unfold step depth start :=
  unfoldByReplay_eq_unfold step start depth [] start rfl

end Notation
