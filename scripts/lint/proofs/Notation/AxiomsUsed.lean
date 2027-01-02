import Notation.Tree

/-! The axioms each theorem rests on. A theorem that comes to rest on another axiom, or
on an unfinished proof, fails here. -/

/-- info: 'Notation.unfold_eq_of_steps_alike' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Notation.unfold_eq_of_steps_alike

/-- info: 'Notation.feed_append' depends on axioms: [propext] -/
#guard_msgs in
#print axioms Notation.feed_append

/-- info: 'Notation.unfoldByReplay_eq_unfold' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Notation.unfoldByReplay_eq_unfold

/-- info: 'Notation.unfoldByReplay_nil_eq_unfold' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Notation.unfoldByReplay_nil_eq_unfold

/-- info: 'Notation.unfold_of_a_tree_shows_the_tree' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Notation.unfold_of_a_tree_shows_the_tree

/-- info: 'Notation.replay_of_a_tree_shows_the_tree' depends on axioms: [propext, Quot.sound] -/
#guard_msgs in
#print axioms Notation.replay_of_a_tree_shows_the_tree
