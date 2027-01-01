import Authority.Evaluation

/-! The same evaluation as a function that can be run, and that it says nothing the
relation does not. -/

namespace Authority

/-- Runs the term for at most `fuel` nested steps. `none` when it gets stuck or runs out. -/
def evaluate (handler : Value → Value) (capabilityResult : Nat → Value → Value) :
    Nat → Environment → Term → Option (Value × List Event)
  | 0, _, _ => none
  | _ + 1, environment, .reference index =>
    match environment.lookup index with
    | some value => some (value, [])
    | none => none
  | _ + 1, _, .number n => some (.number n, [])
  | _ + 1, _, .ambientCapability name => some (.capability name, [])
  | _ + 1, environment, .function body => some (.closure environment body, [])
  | fuel + 1, environment, .apply callee argument =>
    match evaluate handler capabilityResult fuel environment callee with
    | some (.closure closedOver body, calleeEvents) =>
      match evaluate handler capabilityResult fuel environment argument with
      | some (argumentValue, argumentEvents) =>
        match evaluate handler capabilityResult fuel (.bind argumentValue closedOver) body with
        | some (value, bodyEvents) => some (value, calleeEvents ++ argumentEvents ++ bodyEvents)
        | none => none
      | none => none
    | _ => none
  | fuel + 1, environment, .pair left right =>
    match evaluate handler capabilityResult fuel environment left with
    | some (leftValue, leftEvents) =>
      match evaluate handler capabilityResult fuel environment right with
      | some (rightValue, rightEvents) =>
        some (.pair leftValue rightValue, leftEvents ++ rightEvents)
      | none => none
    | none => none
  | fuel + 1, environment, .first whole =>
    match evaluate handler capabilityResult fuel environment whole with
    | some (.pair leftValue _, events) => some (leftValue, events)
    | _ => none
  | fuel + 1, environment, .second whole =>
    match evaluate handler capabilityResult fuel environment whole with
    | some (.pair _ rightValue, events) => some (rightValue, events)
    | _ => none
  | fuel + 1, environment, .callCapability target argument =>
    match evaluate handler capabilityResult fuel environment target with
    | some (.capability name, targetEvents) =>
      match evaluate handler capabilityResult fuel environment argument with
      | some (argumentValue, argumentEvents) =>
        some (capabilityResult name argumentValue,
          targetEvents ++ argumentEvents ++ [.calledDirectly name argumentValue])
      | none => none
    | _ => none
  | fuel + 1, environment, .perform operation =>
    match evaluate handler capabilityResult fuel environment operation with
    | some (operationValue, events) =>
      some (handler operationValue, events ++ [.handedToHandler operationValue])
    | none => none

/-- What `evaluate` returns is a run of the relation: it is the relation that the theorems
are about, and the function that is run against the real interpreter. -/
theorem evaluate_sound {handler : Value → Value} {capabilityResult : Nat → Value → Value} :
    ∀ {fuel : Nat} {environment : Environment} {term : Term} {value : Value}
      {events : List Event},
    evaluate handler capabilityResult fuel environment term = some (value, events) →
    Evaluates handler capabilityResult environment term value events
  | 0, _, _, _, _, ran => by simp [evaluate] at ran
  | _ + 1, _, .reference _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next found =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .reference found
    · simp at ran
  | _ + 1, _, .number _, _, _, ran => by
    simp [evaluate] at ran
    obtain ⟨rfl, rfl⟩ := ran
    exact .number
  | _ + 1, _, .ambientCapability _, _, _, ran => by
    simp [evaluate] at ran
    obtain ⟨rfl, rfl⟩ := ran
    exact .ambientCapability
  | _ + 1, _, .function _, _, _, ran => by
    simp [evaluate] at ran
    obtain ⟨rfl, rfl⟩ := ran
    exact .function
  | _ + 1, _, .apply _ _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofCallee =>
      split at ran
      · next ofArgument =>
        split at ran
        · next ofBody =>
          simp at ran
          obtain ⟨rfl, rfl⟩ := ran
          simpa [List.append_assoc] using Evaluates.apply (evaluate_sound ofCallee)
            (evaluate_sound ofArgument) (evaluate_sound ofBody)
        · simp at ran
      · simp at ran
    · simp at ran
  | _ + 1, _, .pair _ _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofLeft =>
      split at ran
      · next ofRight =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        exact .pair (evaluate_sound ofLeft) (evaluate_sound ofRight)
      · simp at ran
    · simp at ran
  | _ + 1, _, .first _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofWhole =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .first (evaluate_sound ofWhole)
    · simp at ran
  | _ + 1, _, .second _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofWhole =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .second (evaluate_sound ofWhole)
    · simp at ran
  | _ + 1, _, .callCapability _ _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofTarget =>
      split at ran
      · next ofArgument =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        simpa [List.append_assoc] using Evaluates.callCapability (evaluate_sound ofTarget)
          (evaluate_sound ofArgument)
      · simp at ran
    · simp at ran
  | _ + 1, _, .perform _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofOperation =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .perform (evaluate_sound ofOperation)
    · simp at ran

end Authority
