import Authority.PureLayer
import Authority.CopiedOutcomes
import Authority.EachAssumptionIsNeeded
import Authority.Interpreter

/-! The axioms each theorem rests on. A theorem that comes to rest on another axiom, or
on an unfinished proof, fails here. -/

/-- info: 'Authority.Environment.CapabilityFree.lookup' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.Environment.CapabilityFree.lookup

/-- info: 'Authority.AllThroughHandler.nothing' does not depend on any axioms -/
#guard_msgs in
#print axioms Authority.AllThroughHandler.nothing

/-- info: 'Authority.AllThroughHandler.append' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.AllThroughHandler.append

/-- info: 'Authority.pure_layer_has_no_authority' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.pure_layer_has_no_authority

/-- info: 'Authority.operations_made_by_pure_code_are_capability_free' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.operations_made_by_pure_code_are_capability_free

/-- info: 'Authority.ambient_authority_acts' does not depend on any axioms -/
#guard_msgs in
#print axioms Authority.ambient_authority_acts

/-- info: 'Authority.capability_in_a_message_acts' does not depend on any axioms -/
#guard_msgs in
#print axioms Authority.capability_in_a_message_acts

/-- info: 'Authority.capability_in_an_extra_field_acts' does not depend on any axioms -/
#guard_msgs in
#print axioms Authority.capability_in_an_extra_field_acts

/-- info: 'Authority.function_in_an_outcome_acts' does not depend on any axioms -/
#guard_msgs in
#print axioms Authority.function_in_an_outcome_acts

/-- info: 'Authority.ambient_authority_in_a_clause_acts' does not depend on any axioms -/
#guard_msgs in
#print axioms Authority.ambient_authority_in_a_clause_acts

/-- info: 'Authority.nothing_runs_after_an_end' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.nothing_runs_after_an_end

/-- info: 'Authority.Value.copyAsData_capabilityFree' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.Value.copyAsData_capabilityFree

/-- info: 'Authority.Value.copyAsData_same' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.Value.copyAsData_same

/-- info: 'Authority.pure_layer_has_no_authority_over_copied_outcomes' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.pure_layer_has_no_authority_over_copied_outcomes

/-- info: 'Authority.evaluate_sound' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.evaluate_sound

/-- info: 'Authority.a_step_has_no_authority_over_copied_messages' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Authority.a_step_has_no_authority_over_copied_messages
