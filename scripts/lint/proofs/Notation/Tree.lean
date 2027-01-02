import Notation.Replay

/-! The tree a block stands for, taken as a machine: replaying it shows the tree. -/

namespace Notation

/-- The tree a block stands for: each node a program, each branch an outcome of it. -/
inductive Tree (A E O : Type) where
  /-- The block returns. -/
  | returned (value : A)
  /-- The block yields `program`, and goes on as `next` says. -/
  | yielded (program : E) (next : O → Tree A E O)

variable {A E O : Type}

/-- The tree as a machine: its state is the subtree it has reached. -/
def Tree.step : Tree A E O → Step A E O (Tree A E O)
  | .returned value => .returned value
  | .yielded program next => .yielded program next

/-- The tree, down to a depth. -/
def Tree.seen : Nat → Tree A E O → Seen A E O
  | 0, _ => .cut
  | _ + 1, .returned value => .returned value
  | depth + 1, .yielded program next =>
    .yielded program (fun outcome => Tree.seen depth (next outcome))

/-- Run forward, the machine of a tree shows the tree. -/
theorem unfold_of_a_tree_shows_the_tree : ∀ (depth : Nat) (tree : Tree A E O),
    unfold Tree.step depth tree = Tree.seen depth tree := by
  intro depth
  induction depth with
  | zero => intro tree; rfl
  | succ depth ih =>
    intro tree
    cases tree with
    | returned value => rfl
    | yielded program next =>
      simp only [unfold, Tree.step, Tree.seen, Seen.yielded.injEq, true_and]
      funext outcome
      exact ih (next outcome)

/-- Replayed from its start for every step, the machine of a tree shows the tree. -/
theorem replay_of_a_tree_shows_the_tree (depth : Nat) (tree : Tree A E O) :
    unfoldByReplay Tree.step tree depth [] = Tree.seen depth tree := by
  rw [unfoldByReplay_nil_eq_unfold, unfold_of_a_tree_shows_the_tree]

end Notation
