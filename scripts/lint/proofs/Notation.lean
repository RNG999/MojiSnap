import Notation.Machine
import Notation.Replay
import Notation.Tree
import Notation.AxiomsUsed

/-!
What `Effect.gen` of mojisnap is, said without a generator.

A block stands for a tree: each node a program that the block yields, each branch an outcome
of it (`Notation.Tree`). `gen` is that tree flattened, node by node, with `bind`. A generator is
not the tree but a machine that can be run forward once (`Notation.Step`), so the tree has to
be unfolded from it (`Notation.unfold`), and the machine's place can be held in more than one
way: by the outcomes so far, replaying the block to get there (`Notation.unfoldByReplay`), or by
the machine itself.

* `Notation.replay_of_a_tree_shows_the_tree`: replay gives back the tree a block stands for.
* `Notation.unfoldByReplay_eq_unfold`: replaying to a place shows what going on from that
  place shows, so the two ways of holding the place give one tree, and so one program.
* `Notation.unfold_eq_of_steps_alike`: the same of any two ways whose places step alike.

What makes each assumption of `Notation.unfoldByReplay_nil_eq_unfold` true of the code:

* `step`   a body is a function of the outcomes it has been given: run again with the same
           outcomes, it yields the same programs. effect/replay keeps a body from rebinding,
           and effect/purity from reading what could differ between two runs
* `start`  a run of the body from its start: `gen` of src/shared/model/effect.ts calls the
           body anew each time the program is started, and for each replay
* `depth`  any depth; a body that never returns is seen as far as one looks

What is taken on trust:

* that a body is such a machine at all: the model has no state shared between two runs of a
  body, and no generator that is run while it is running;
* that flattening with `bind` is a function of the tree: the model stops at the tree, and
  src/shared/model/effect.gen.pbt.ts holds `gen` to the chain of `bind` it stands for;
* Lean's kernel, with `propext` and `Quot.sound` where `Notation.AxiomsUsed` lists them.

Not in this model: that a generator can be run forward only once. A `gen` that holds its
place by the generator must go back to replay when a place is reached a second time, and that
it does is not proved here.
-/
