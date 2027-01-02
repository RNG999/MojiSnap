import Authority.Evaluation

/-! The same evaluation as a function that can be run, and that it says nothing the
relation does not. -/

namespace Authority

/-- Runs the term for at most `fuel` nested steps. `none` when it gets stuck or runs out. -/
def evaluate (handler : Value → Value) (capabilityResult : Nat → Value → Value) :
    Nat → Environment → Term → Option (Outcome × List Event)
  | 0, _, _ => none
  | _ + 1, environment, .reference index =>
    match environment.lookup index with
    | some value => some (.returned value, [])
    | none => none
  | _ + 1, _, .number n => some (.returned (.number n), [])
  | _ + 1, _, .ambientCapability name => some (.returned (.capability name), [])
  | _ + 1, environment, .function body => some (.returned (.closure environment body), [])
  | fuel + 1, environment, .apply callee argument =>
    match evaluate handler capabilityResult fuel environment callee with
    | some (.ended final, events) => some (.ended final, events)
    | some (.returned (.closure closedOver body), calleeEvents) =>
      match evaluate handler capabilityResult fuel environment argument with
      | some (.ended final, argumentEvents) => some (.ended final, calleeEvents ++ argumentEvents)
      | some (.returned argumentValue, argumentEvents) =>
        match evaluate handler capabilityResult fuel (.bind argumentValue closedOver) body with
        | some (outcome, bodyEvents) =>
          some (outcome, calleeEvents ++ argumentEvents ++ bodyEvents)
        | none => none
      | none => none
    | _ => none
  | fuel + 1, environment, .pair left right =>
    match evaluate handler capabilityResult fuel environment left with
    | some (.ended final, events) => some (.ended final, events)
    | some (.returned leftValue, leftEvents) =>
      match evaluate handler capabilityResult fuel environment right with
      | some (.ended final, rightEvents) => some (.ended final, leftEvents ++ rightEvents)
      | some (.returned rightValue, rightEvents) =>
        some (.returned (.pair leftValue rightValue), leftEvents ++ rightEvents)
      | none => none
    | none => none
  | fuel + 1, environment, .first whole =>
    match evaluate handler capabilityResult fuel environment whole with
    | some (.ended final, events) => some (.ended final, events)
    | some (.returned (.pair leftValue _), events) => some (.returned leftValue, events)
    | _ => none
  | fuel + 1, environment, .second whole =>
    match evaluate handler capabilityResult fuel environment whole with
    | some (.ended final, events) => some (.ended final, events)
    | some (.returned (.pair _ rightValue), events) => some (.returned rightValue, events)
    | _ => none
  | fuel + 1, environment, .callCapability target argument =>
    match evaluate handler capabilityResult fuel environment target with
    | some (.ended final, events) => some (.ended final, events)
    | some (.returned (.capability name), targetEvents) =>
      match evaluate handler capabilityResult fuel environment argument with
      | some (.ended final, argumentEvents) => some (.ended final, targetEvents ++ argumentEvents)
      | some (.returned argumentValue, argumentEvents) =>
        some (.returned (capabilityResult name argumentValue),
          targetEvents ++ argumentEvents ++ [.calledDirectly name argumentValue])
      | none => none
    | _ => none
  | fuel + 1, environment, .perform operation =>
    match evaluate handler capabilityResult fuel environment operation with
    | some (.ended final, events) => some (.ended final, events)
    | some (.returned operationValue, events) =>
      some (.returned (handler operationValue), events ++ [.handedToHandler operationValue])
    | none => none
  | fuel + 1, environment, .endWith final =>
    match evaluate handler capabilityResult fuel environment final with
    | some (.ended earlier, events) => some (.ended earlier, events)
    | some (.returned finalValue, events) => some (.ended finalValue, events)
    | none => none
  | fuel + 1, environment, .handle body onReturn onEnd =>
    match evaluate handler capabilityResult fuel environment body with
    | some (.returned bodyValue, bodyEvents) =>
      match evaluate handler capabilityResult fuel (.bind bodyValue environment) onReturn with
      | some (outcome, laterEvents) => some (outcome, bodyEvents ++ laterEvents)
      | none => none
    | some (.ended final, bodyEvents) =>
      match evaluate handler capabilityResult fuel (.bind final environment) onEnd with
      | some (outcome, laterEvents) => some (outcome, bodyEvents ++ laterEvents)
      | none => none
    | none => none

/-- What `evaluate` returns is a run of the relation: it is the relation that the theorems
are about, and the function that is run against the real interpreter. -/
theorem evaluate_sound {handler : Value → Value} {capabilityResult : Nat → Value → Value} :
    ∀ {fuel : Nat} {environment : Environment} {term : Term} {outcome : Outcome}
      {events : List Event},
    evaluate handler capabilityResult fuel environment term = some (outcome, events) →
    Evaluates handler capabilityResult environment term outcome events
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
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .applyCalleeEnds (evaluate_sound ofCallee)
    · next ofCallee =>
      split at ran
      · next ofArgument =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        exact .applyArgumentEnds (evaluate_sound ofCallee) (evaluate_sound ofArgument)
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
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .pairLeftEnds (evaluate_sound ofLeft)
    · next ofLeft =>
      split at ran
      · next ofRight =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        exact .pairRightEnds (evaluate_sound ofLeft) (evaluate_sound ofRight)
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
      exact .firstEnds (evaluate_sound ofWhole)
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
      exact .secondEnds (evaluate_sound ofWhole)
    · next ofWhole =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .second (evaluate_sound ofWhole)
    · simp at ran
  | _ + 1, _, .callCapability _ _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofTarget =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .callTargetEnds (evaluate_sound ofTarget)
    · next ofTarget =>
      split at ran
      · next ofArgument =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        exact .callArgumentEnds (evaluate_sound ofTarget) (evaluate_sound ofArgument)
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
      exact .performEnds (evaluate_sound ofOperation)
    · next ofOperation =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .perform (evaluate_sound ofOperation)
    · simp at ran
  | _ + 1, _, .endWith _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofFinal =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .endWithEnds (evaluate_sound ofFinal)
    · next ofFinal =>
      simp at ran
      obtain ⟨rfl, rfl⟩ := ran
      exact .endWith (evaluate_sound ofFinal)
    · simp at ran
  | _ + 1, _, .handle _ _ _, _, _, ran => by
    simp only [evaluate] at ran
    split at ran
    · next ofBody =>
      split at ran
      · next ofLater =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        exact .handleReturned (evaluate_sound ofBody) (evaluate_sound ofLater)
      · simp at ran
    · next ofBody =>
      split at ran
      · next ofLater =>
        simp at ran
        obtain ⟨rfl, rfl⟩ := ran
        exact .handleEnded (evaluate_sound ofBody) (evaluate_sound ofLater)
      · simp at ran
    · simp at ran

end Authority
