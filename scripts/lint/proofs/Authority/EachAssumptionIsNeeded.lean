import Authority.Evaluation

/-! Runs in which a capability is called, one for each assumption of
`Authority.pure_layer_has_no_authority` left out. -/

namespace Authority

/-- A handler that outcomes with the operation it was handed. -/
def echoHandler : Value → Value := fun operation => operation

/-- A world in which calling a capability returns nothing of interest. -/
def inertWorld : Nat → Value → Value := fun _ _ => .number 0

/-- Without `codeNamesNoCapability`: code that names a capability calls it. -/
theorem ambient_authority_acts :
    Evaluates echoHandler inertWorld .empty
      (.callCapability (.ambientCapability 7) (.number 1)) (.number 0)
      [.calledDirectly 7 (.number 1)] :=
  .callCapability .ambientCapability .number

/-- Without `givenIsCapabilityFree`: a message that carries a capability lets the code
call it. -/
theorem capability_in_a_message_acts :
    Evaluates echoHandler inertWorld (.bind (.capability 7) .empty)
      (.callCapability (.reference 0) (.number 1)) (.number 0)
      [.calledDirectly 7 (.number 1)] :=
  .callCapability (.reference rfl) .number

/-- A handler whose outcome has a capability in a field the code was not told about. -/
def outcomeWithExtraField : Value → Value := fun _ => .pair (.number 5) (.capability 7)

/-- Without `handlerOutcomesCapabilityFree`: the code reaches the capability by reading
the field. -/
theorem capability_in_an_extra_field_acts :
    Evaluates outcomeWithExtraField inertWorld .empty
      (.callCapability (.second (.perform (.number 0))) (.number 1)) (.number 0)
      [.handedToHandler (.number 0), .calledDirectly 7 (.number 1)] := by
  have asked : Evaluates outcomeWithExtraField inertWorld .empty (.perform (.number 0))
      (.pair (.number 5) (.capability 7)) [.handedToHandler (.number 0)] :=
    Evaluates.perform (handler := outcomeWithExtraField) (operationValue := .number 0) .number
  exact Evaluates.callCapability (.second asked) .number

/-- A handler whose outcome is a function that closed over a capability. -/
def outcomeClosingOverCapability : Value → Value :=
  fun _ => .closure (.bind (.capability 7) .empty) (.callCapability (.reference 1) (.reference 0))

/-- Without `handlerOutcomesCapabilityFree`: the code only applies the function, and the
capability is called. -/
theorem function_in_an_outcome_acts :
    Evaluates outcomeClosingOverCapability inertWorld .empty
      (.apply (.perform (.number 0)) (.number 1)) (.number 0)
      [.handedToHandler (.number 0), .calledDirectly 7 (.number 1)] := by
  have asked : Evaluates outcomeClosingOverCapability inertWorld .empty (.perform (.number 0))
      (.closure (.bind (.capability 7) .empty) (.callCapability (.reference 1) (.reference 0)))
      [.handedToHandler (.number 0)] :=
    Evaluates.perform (handler := outcomeClosingOverCapability) (operationValue := .number 0)
      .number
  have called : Evaluates outcomeClosingOverCapability inertWorld
      (.bind (.number 1) (.bind (.capability 7) .empty))
      (.callCapability (.reference 1) (.reference 0)) (.number 0)
      [.calledDirectly 7 (.number 1)] :=
    Evaluates.callCapability (.reference rfl) (.reference rfl)
  exact Evaluates.apply asked .number called

end Authority
