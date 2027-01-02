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
      (.callCapability (.ambientCapability 7) (.number 1)) (.returned (.number 0))
      [.calledDirectly 7 (.number 1)] :=
  .callCapability .ambientCapability .number

/-- Without `givenIsCapabilityFree`: a message that carries a capability lets the code
call it. -/
theorem capability_in_a_message_acts :
    Evaluates echoHandler inertWorld (.bind (.capability 7) .empty)
      (.callCapability (.reference 0) (.number 1)) (.returned (.number 0))
      [.calledDirectly 7 (.number 1)] :=
  .callCapability (.reference rfl) .number

/-- A handler whose outcome has a capability in a field the code was not told about. -/
def outcomeWithExtraField : Value → Value := fun _ => .pair (.number 5) (.capability 7)

/-- Without `handlerOutcomesCapabilityFree`: the code reaches the capability by reading
the field. -/
theorem capability_in_an_extra_field_acts :
    Evaluates outcomeWithExtraField inertWorld .empty
      (.callCapability (.second (.perform (.number 0))) (.number 1)) (.returned (.number 0))
      [.handedToHandler (.number 0), .calledDirectly 7 (.number 1)] := by
  have asked : Evaluates outcomeWithExtraField inertWorld .empty (.perform (.number 0))
      (.returned (.pair (.number 5) (.capability 7))) [.handedToHandler (.number 0)] :=
    Evaluates.perform (handler := outcomeWithExtraField) (operationValue := .number 0) .number
  exact Evaluates.callCapability (.second asked) .number

/-- A handler whose outcome is a function that closed over a capability. -/
def outcomeClosingOverCapability : Value → Value :=
  fun _ => .closure (.bind (.capability 7) .empty) (.callCapability (.reference 1) (.reference 0))

/-- Without `handlerOutcomesCapabilityFree`: the code only applies the function, and the
capability is called. -/
theorem function_in_an_outcome_acts :
    Evaluates outcomeClosingOverCapability inertWorld .empty
      (.apply (.perform (.number 0)) (.number 1)) (.returned (.number 0))
      [.handedToHandler (.number 0), .calledDirectly 7 (.number 1)] := by
  have asked : Evaluates outcomeClosingOverCapability inertWorld .empty (.perform (.number 0))
      (.returned (.closure (.bind (.capability 7) .empty)
        (.callCapability (.reference 1) (.reference 0))))
      [.handedToHandler (.number 0)] :=
    Evaluates.perform (handler := outcomeClosingOverCapability) (operationValue := .number 0)
      .number
  have called : Evaluates outcomeClosingOverCapability inertWorld
      (.bind (.number 1) (.bind (.capability 7) .empty))
      (.callCapability (.reference 1) (.reference 0)) (.returned (.number 0))
      [.calledDirectly 7 (.number 1)] :=
    Evaluates.callCapability (.reference rfl) (.reference rfl)
  exact Evaluates.apply asked .number called

/-- Without `codeNamesNoCapability`, in a clause: the code that goes on where a handled
program ends is code of the pure layer like any other, and calls a capability it names. -/
theorem ambient_authority_in_a_clause_acts :
    Evaluates echoHandler inertWorld .empty
      (.handle (.endWith (.number 1)) (.reference 0)
        (.callCapability (.ambientCapability 7) (.reference 0)))
      (.returned (.number 0)) [.calledDirectly 7 (.number 1)] :=
  .handleEnded (.endWith .number) (.callCapability .ambientCapability (.reference rfl))

/-- A program that ends hands the handler nothing after the end: the operation written
after it does not run. -/
theorem nothing_runs_after_an_end :
    Evaluates echoHandler inertWorld .empty
      (.handle (.pair (.perform (.number 1)) (.pair (.endWith (.number 2)) (.perform (.number 3))))
        (.reference 0) (.reference 0))
      (.returned (.number 2)) [.handedToHandler (.number 1)] := by
  have asked : Evaluates echoHandler inertWorld .empty (.perform (.number 1))
      (.returned (.number 1)) [.handedToHandler (.number 1)] :=
    Evaluates.perform (handler := echoHandler) (operationValue := .number 1) .number
  have ended := Evaluates.pairRightEnds asked (.pairLeftEnds (right := .perform (.number 3))
    (.endWith (handler := echoHandler) (capabilityResult := inertWorld) (environment := .empty)
      (.number (n := 2))))
  simpa using Evaluates.handleEnded (onReturn := .reference 0) ended (.reference rfl)

end Authority
