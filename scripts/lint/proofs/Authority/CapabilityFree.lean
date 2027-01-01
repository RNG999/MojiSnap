import Authority.Evaluation

/-! Values no capability can be reached from, and runs that called none. -/

namespace Authority

mutual
  /-- No capability can be reached from the value. A function is capability-free when its
  code names no capability and everything it closed over is capability-free. -/
  inductive Value.CapabilityFree : Value → Prop where
    /-- A number holds nothing. -/
    | number : Value.CapabilityFree (.number n)
    /-- A pair of capability-free values. -/
    | pair :
        Value.CapabilityFree left → Value.CapabilityFree right →
        Value.CapabilityFree (.pair left right)
    /-- A function that names no capability and closed over none. -/
    | closure :
        Environment.CapabilityFree closedOver → body.NamesNoCapability →
        Value.CapabilityFree (.closure closedOver body)
  /-- No capability can be reached from what the variables stand for. -/
  inductive Environment.CapabilityFree : Environment → Prop where
    /-- Nothing is bound. -/
    | empty : Environment.CapabilityFree .empty
    /-- One more capability-free value is bound. -/
    | bind :
        Value.CapabilityFree value → Environment.CapabilityFree outer →
        Environment.CapabilityFree (.bind value outer)
end

/-- A variable of a capability-free environment stands for a capability-free value. -/
theorem Environment.CapabilityFree.lookup :
    ∀ {environment : Environment} {index : Nat} {value : Value},
    environment.CapabilityFree → environment.lookup index = some value → value.CapabilityFree
  | .empty, _, _, _, found => by simp [Environment.lookup] at found
  | .bind _ _, 0, _, .bind valueFree _, found => by
    simp [Environment.lookup] at found
    exact found ▸ valueFree
  | .bind _ _, _ + 1, _, .bind _ outerFree, found =>
    Environment.CapabilityFree.lookup outerFree (by simpa [Environment.lookup] using found)

/-- Everything that happened went through the handler, and what it was handed is
capability-free. -/
def AllThroughHandler (events : List Event) : Prop :=
  ∀ event, event ∈ events →
    ∃ operation, event = .handedToHandler operation ∧ operation.CapabilityFree

/-- Nothing happened. -/
theorem AllThroughHandler.nothing : AllThroughHandler [] := by
  intro event found; cases found

/-- One run after another. -/
theorem AllThroughHandler.append
    (earlier : AllThroughHandler earlierEvents) (later : AllThroughHandler laterEvents) :
    AllThroughHandler (earlierEvents ++ laterEvents) := by
  intro event found
  rcases List.mem_append.mp found with found | found
  · exact earlier event found
  · exact later event found

end Authority
