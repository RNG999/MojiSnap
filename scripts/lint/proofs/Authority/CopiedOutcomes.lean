import Authority.PureLayer

/-! A runtime that hands on copies of outcomes and of messages needs no assumption about
the handler or about the message. -/

namespace Authority

/-- The copy of an outcome that the interpreter hands on: numbers and pairs of them, built
anew. An outcome that holds anything else is refused. -/
def Value.copyAsData : Value → Option Value
  | .number n => some (.number n)
  | .pair left right =>
    match left.copyAsData, right.copyAsData with
    | some leftCopy, some rightCopy => some (.pair leftCopy rightCopy)
    | _, _ => none
  | .capability _ => none
  | .closure _ _ => none

/-- A copy is capability-free, whatever it is a copy of. -/
theorem Value.copyAsData_capabilityFree :
    ∀ {value copy : Value}, value.copyAsData = some copy → copy.CapabilityFree
  | .number _, _, copied => by
    simp [Value.copyAsData] at copied
    exact copied ▸ .number
  | .pair left right, _, copied => by
    simp only [Value.copyAsData] at copied
    split at copied
    · next leftCopied rightCopied =>
      simp at copied
      exact copied ▸ .pair (copyAsData_capabilityFree leftCopied)
        (copyAsData_capabilityFree rightCopied)
    · simp at copied
  | .capability _, _, copied => by simp [Value.copyAsData] at copied
  | .closure _ _, _, copied => by simp [Value.copyAsData] at copied

/-- A copy is equal to what it is a copy of: copying changes no outcome that it accepts. -/
theorem Value.copyAsData_same :
    ∀ {value copy : Value}, value.copyAsData = some copy → copy = value
  | .number _, _, copied => by
    simp [Value.copyAsData] at copied
    exact copied.symm
  | .pair left right, _, copied => by
    simp only [Value.copyAsData] at copied
    split at copied
    · next leftCopied rightCopied =>
      simp at copied
      rw [← copied, copyAsData_same leftCopied, copyAsData_same rightCopied]
    · simp at copied
  | .capability _, _, copied => by simp [Value.copyAsData] at copied
  | .closure _ _, _, copied => by simp [Value.copyAsData] at copied

/-- The handler as the pure layer meets it: each outcome is copied on the way. The real
interpreter stops the run at an outcome it refuses; here a number stands in for it, so the
model runs on where the real run has stopped, and what holds of the model's run holds of
the shorter real one. -/
def outcomesCopied (handler : Value → Value) (operation : Value) : Value :=
  ((handler operation).copyAsData).getD (.number 0)

/-- The pure layer has no authority of its own, whatever the handler outcomes, once the
interpreter copies the outcomes: `handlerOutcomesCapabilityFree` of
`Authority.pure_layer_has_no_authority` is then true by construction. -/
theorem pure_layer_has_no_authority_over_copied_outcomes
    {handler : Value → Value} {capabilityResult : Nat → Value → Value}
    (givenIsCapabilityFree : environment.CapabilityFree)
    (codeNamesNoCapability : term.NamesNoCapability)
    (run : Evaluates (outcomesCopied handler) capabilityResult environment term outcome
      events) :
    outcome.value.CapabilityFree ∧ AllThroughHandler events := by
  refine pure_layer_has_no_authority ?_ givenIsCapabilityFree codeNamesNoCapability run
  intro operation _
  unfold outcomesCopied
  cases copied : (handler operation).copyAsData with
  | none => exact .number
  | some copy => exact Value.copyAsData_capabilityFree copied

/-- One step of a program: `update` runs on the model and on a copy of the message. If the
model is capability-free, so are the next model and the commands (the value), whatever was
sent as the message and whatever the handler outcomes. The first model is made by the pure
layer, so every model is capability-free: `givenIsCapabilityFree` of
`Authority.pure_layer_has_no_authority` is then true by construction. -/
theorem a_step_has_no_authority_over_copied_messages
    {handler : Value → Value} {capabilityResult : Nat → Value → Value}
    {model message copy : Value}
    (modelIsCapabilityFree : model.CapabilityFree)
    (copied : message.copyAsData = some copy)
    (updateNamesNoCapability : update.NamesNoCapability)
    (run : Evaluates (outcomesCopied handler) capabilityResult
      (.bind copy (.bind model .empty)) update outcome events) :
    outcome.value.CapabilityFree ∧ AllThroughHandler events :=
  pure_layer_has_no_authority_over_copied_outcomes
    (.bind (Value.copyAsData_capabilityFree copied) (.bind modelIsCapabilityFree .empty))
    updateNamesNoCapability run

end Authority
