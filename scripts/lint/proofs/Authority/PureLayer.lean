import Authority.CapabilityFree

/-! The pure layer has no authority of its own. -/

namespace Authority

/--
The pure layer has no authority of its own.

Assumptions, each of which `Authority.EachAssumptionIsNeeded` shows to be needed:
* `handlerOutcomesCapabilityFree`  the handler outcomes a capability-free operation with a
  capability-free value;
* `givenIsCapabilityFree`         what the code is given (model, message) is capability-free;
* `codeNamesNoCapability`         the code names no capability.
-/
theorem pure_layer_has_no_authority
    {handler : Value → Value} {capabilityResult : Nat → Value → Value}
    (handlerOutcomesCapabilityFree :
      ∀ operation, operation.CapabilityFree → (handler operation).CapabilityFree)
    (givenIsCapabilityFree : environment.CapabilityFree)
    (codeNamesNoCapability : term.NamesNoCapability)
    (run : Evaluates handler capabilityResult environment term outcome events) :
    outcome.value.CapabilityFree ∧ AllThroughHandler events := by
  induction run with
  | reference found => exact ⟨givenIsCapabilityFree.lookup found, .nothing⟩
  | number => exact ⟨.number, .nothing⟩
  | ambientCapability => exact absurd codeNamesNoCapability (by simp [Term.NamesNoCapability])
  | function => exact ⟨.closure givenIsCapabilityFree codeNamesNoCapability, .nothing⟩
  | apply _ _ _ ofCallee ofArgument ofBody =>
    obtain ⟨calleeCode, argumentCode⟩ := codeNamesNoCapability
    obtain ⟨closureFree, calleeEvents⟩ := ofCallee givenIsCapabilityFree calleeCode
    obtain ⟨argumentFree, argumentEvents⟩ := ofArgument givenIsCapabilityFree argumentCode
    cases closureFree with
    | closure closedOverFree bodyCode =>
      obtain ⟨valueFree, bodyEvents⟩ := ofBody (.bind argumentFree closedOverFree) bodyCode
      exact ⟨valueFree, (calleeEvents.append argumentEvents).append bodyEvents⟩
  | applyCalleeEnds _ ofCallee => exact ofCallee givenIsCapabilityFree codeNamesNoCapability.1
  | applyArgumentEnds _ _ ofCallee ofArgument =>
    obtain ⟨calleeCode, argumentCode⟩ := codeNamesNoCapability
    obtain ⟨_, calleeEvents⟩ := ofCallee givenIsCapabilityFree calleeCode
    obtain ⟨finalFree, argumentEvents⟩ := ofArgument givenIsCapabilityFree argumentCode
    exact ⟨finalFree, calleeEvents.append argumentEvents⟩
  | pair _ _ ofLeft ofRight =>
    obtain ⟨leftCode, rightCode⟩ := codeNamesNoCapability
    obtain ⟨leftFree, leftEvents⟩ := ofLeft givenIsCapabilityFree leftCode
    obtain ⟨rightFree, rightEvents⟩ := ofRight givenIsCapabilityFree rightCode
    exact ⟨.pair leftFree rightFree, leftEvents.append rightEvents⟩
  | pairLeftEnds _ ofLeft => exact ofLeft givenIsCapabilityFree codeNamesNoCapability.1
  | pairRightEnds _ _ ofLeft ofRight =>
    obtain ⟨leftCode, rightCode⟩ := codeNamesNoCapability
    obtain ⟨_, leftEvents⟩ := ofLeft givenIsCapabilityFree leftCode
    obtain ⟨finalFree, rightEvents⟩ := ofRight givenIsCapabilityFree rightCode
    exact ⟨finalFree, leftEvents.append rightEvents⟩
  | firstEnds _ ofWhole => exact ofWhole givenIsCapabilityFree codeNamesNoCapability
  | secondEnds _ ofWhole => exact ofWhole givenIsCapabilityFree codeNamesNoCapability
  | first _ ofWhole =>
    obtain ⟨wholeFree, wholeEvents⟩ := ofWhole givenIsCapabilityFree codeNamesNoCapability
    cases wholeFree with
    | pair leftFree _ => exact ⟨leftFree, wholeEvents⟩
  | second _ ofWhole =>
    obtain ⟨wholeFree, wholeEvents⟩ := ofWhole givenIsCapabilityFree codeNamesNoCapability
    cases wholeFree with
    | pair _ rightFree => exact ⟨rightFree, wholeEvents⟩
  | callCapability _ _ ofTarget _ =>
    obtain ⟨targetCode, _⟩ := codeNamesNoCapability
    obtain ⟨targetFree, _⟩ := ofTarget givenIsCapabilityFree targetCode
    cases targetFree
  | callTargetEnds _ ofTarget => exact ofTarget givenIsCapabilityFree codeNamesNoCapability.1
  | callArgumentEnds _ _ ofTarget _ =>
    obtain ⟨targetFree, _⟩ := ofTarget givenIsCapabilityFree codeNamesNoCapability.1
    cases targetFree
  | performEnds _ ofOperation => exact ofOperation givenIsCapabilityFree codeNamesNoCapability
  | endWith _ ofFinal => exact ofFinal givenIsCapabilityFree codeNamesNoCapability
  | endWithEnds _ ofFinal => exact ofFinal givenIsCapabilityFree codeNamesNoCapability
  | handleReturned _ _ ofBody ofLater =>
    obtain ⟨bodyCode, onReturnCode, _⟩ := codeNamesNoCapability
    obtain ⟨bodyFree, bodyEvents⟩ := ofBody givenIsCapabilityFree bodyCode
    obtain ⟨outcomeFree, laterEvents⟩ :=
      ofLater (.bind bodyFree givenIsCapabilityFree) onReturnCode
    exact ⟨outcomeFree, bodyEvents.append laterEvents⟩
  | handleEnded _ _ ofBody ofLater =>
    obtain ⟨bodyCode, _, onEndCode⟩ := codeNamesNoCapability
    obtain ⟨finalFree, bodyEvents⟩ := ofBody givenIsCapabilityFree bodyCode
    obtain ⟨outcomeFree, laterEvents⟩ := ofLater (.bind finalFree givenIsCapabilityFree) onEndCode
    exact ⟨outcomeFree, bodyEvents.append laterEvents⟩
  | perform _ ofOperation =>
    obtain ⟨operationFree, operationEvents⟩ :=
      ofOperation givenIsCapabilityFree codeNamesNoCapability
    refine ⟨handlerOutcomesCapabilityFree _ operationFree, operationEvents.append ?_⟩
    intro event found
    simp at found
    exact ⟨_, found, operationFree⟩

/-- A function the pure layer makes and hands over as part of an operation is
capability-free: it gives the handler no authority the handler did not have. -/
theorem operations_made_by_pure_code_are_capability_free
    {handler : Value → Value} {capabilityResult : Nat → Value → Value}
    (handlerOutcomesCapabilityFree :
      ∀ operation, operation.CapabilityFree → (handler operation).CapabilityFree)
    (givenIsCapabilityFree : environment.CapabilityFree)
    (codeNamesNoCapability : term.NamesNoCapability)
    (run : Evaluates handler capabilityResult environment term outcome events) :
    ∀ operation, Event.handedToHandler operation ∈ events → operation.CapabilityFree := by
  intro operation found
  obtain ⟨_, same, operationFree⟩ :=
    (pure_layer_has_no_authority handlerOutcomesCapabilityFree givenIsCapabilityFree
      codeNamesNoCapability run).2 _ found
  cases same
  exact operationFree

end Authority
