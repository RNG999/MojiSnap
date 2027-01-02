/-! The continuation of an operation call, kept as the segments it is composed of. -/

namespace Continuation

/-- Segments: one, or some and then more. -/
inductive Segments (K : Type) : Type
  /-- One segment. -/
  | one (segment : K)
  /-- Some segments, and then more. -/
  | joined (first rest : Segments K)

variable {K : Type}

/-- How many segments there are. -/
def Segments.count : Segments K → Nat
  | .one _ => 1
  | .joined first rest => first.count + rest.count

/-- How many segments and joins there are. -/
def Segments.nodes : Segments K → Nat
  | .one _ => 1
  | .joined first rest => 1 + first.nodes + rest.nodes

/-- The steps it takes to apply the segments, when each segment returns at once. -/
def Segments.steps : Segments K → Nat
  | .one _ => 1
  | .joined first rest => first.nodes + rest.steps

/-- One step of applying segments of which each returns at once: the first segment is applied
and the rest are left, or segments that lean left are turned to lean right. Nothing is left
once the last segment is applied. -/
def Segments.advance : Segments K → Option (Segments K)
  | .one _ => none
  | .joined (.one _) rest => some rest
  | .joined (.joined head middle) rest => some (.joined head (.joined middle rest))

/-- The segments are all applied in this many steps. -/
inductive AppliedIn : Segments K → Nat → Prop
  /-- The last segment is applied in one step. -/
  | last {segments : Segments K} : segments.advance = none → AppliedIn segments 1
  /-- A step, and then the steps of what it leaves. -/
  | more {segments remaining : Segments K} {steps : Nat} :
    segments.advance = some remaining → AppliedIn remaining steps → AppliedIn segments (steps + 1)

/-- Each step leaves one step fewer. -/
theorem steps_of_advance {segments remaining : Segments K} (advanced : segments.advance = some remaining) :
    segments.steps = remaining.steps + 1 := by
  match segments, advanced with
  | .joined (.one _) rest, advanced =>
    simp only [Segments.advance, Option.some.injEq] at advanced
    subst advanced
    simp only [Segments.steps, Segments.nodes]
    omega
  | .joined (.joined head middle) rest, advanced =>
    simp only [Segments.advance, Option.some.injEq] at advanced
    subst advanced
    simp only [Segments.steps, Segments.nodes]
    omega

/-- Applying takes a step at least. -/
theorem steps_pos (segments : Segments K) : 0 < segments.steps := by
  induction segments with
  | one segment => simp only [Segments.steps]; omega
  | joined first rest _ ih => simp only [Segments.steps]; omega

/-- Segments are applied in exactly the steps counted for them, however they lean. -/
theorem applied_in_steps (segments : Segments K) : AppliedIn segments segments.steps := by
  generalize counted : segments.steps = steps
  induction steps generalizing segments with
  | zero => exact absurd (counted ▸ steps_pos segments) (Nat.lt_irrefl 0)
  | succ fewer ih =>
    cases segments with
    | one segment =>
      simp only [Segments.steps] at counted
      cases Nat.succ.inj counted
      exact .last rfl
    | joined first rest =>
      cases first with
      | one segment =>
        have fewerLeft := steps_of_advance (segments := .joined (.one segment) rest) rfl
        exact .more rfl (ih rest (Nat.add_right_cancel (fewerLeft.symm.trans counted)))
      | joined head middle =>
        have fewerLeft := steps_of_advance (segments := .joined (.joined head middle) rest) rfl
        exact .more rfl (ih _ (Nat.add_right_cancel (fewerLeft.symm.trans counted)))

/-- There is one join fewer than there are segments. -/
theorem nodes_succ_eq_twice_count (segments : Segments K) : segments.nodes + 1 = 2 * segments.count := by
  induction segments with
  | one segment => simp [Segments.nodes, Segments.count]
  | joined first rest ihFirst ihRest =>
    simp only [Segments.nodes, Segments.count]
    omega

/-- The steps are fewer than twice the segments: applying costs in proportion to the binds,
however the binds were nested. -/
theorem steps_lt_twice_count (segments : Segments K) : segments.steps < 2 * segments.count := by
  have bound : ∀ s : Segments K, s.steps ≤ s.nodes := by
    intro s
    induction s with
    | one segment => simp [Segments.steps, Segments.nodes]
    | joined first rest _ ihRest =>
      simp only [Segments.steps, Segments.nodes]
      omega
  have := bound segments
  have := nodes_succ_eq_twice_count segments
  omega

end Continuation
