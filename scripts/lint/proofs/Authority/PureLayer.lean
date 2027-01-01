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
    (run : Evaluates handler capabilityResult environment term value events) :
    value.CapabilityFree ∧ AllThroughHandler events := by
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
  | pair _ _ ofLeft ofRight =>
    obtain ⟨leftCode, rightCode⟩ := codeNamesNoCapability
    obtain ⟨leftFree, leftEvents⟩ := ofLeft givenIsCapabilityFree leftCode
    obtain ⟨rightFree, rightEvents⟩ := ofRight givenIsCapabilityFree rightCode
    exact ⟨.pair leftFree rightFree, leftEvents.append rightEvents⟩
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
    (run : Evaluates handler capabilityResult environment term value events) :
    ∀ operation, Event.handedToHandler operation ∈ events → operation.CapabilityFree := by
  intro operation found
  obtain ⟨_, same, operationFree⟩ :=
    (pure_layer_has_no_authority handlerOutcomesCapabilityFree givenIsCapabilityFree
      codeNamesNoCapability run).2 _ found
  cases same
  exact operationFree

end Authority
