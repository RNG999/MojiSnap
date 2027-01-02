import Continuation.Meaning

/-! The axioms each theorem rests on. A theorem that comes to rest on another axiom, or
on an unfinished proof, fails here. -/

/-- info: 'Continuation.steps_of_advance' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Continuation.steps_of_advance

/-- info: 'Continuation.steps_pos' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Continuation.steps_pos

/-- info: 'Continuation.applied_in_steps' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Continuation.applied_in_steps

/-- info: 'Continuation.nodes_succ_eq_twice_count' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Continuation.nodes_succ_eq_twice_count

/-- info: 'Continuation.steps_lt_twice_count' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Continuation.steps_lt_twice_count

/-- info: 'Continuation.composed_of_rotated' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Continuation.composed_of_rotated
