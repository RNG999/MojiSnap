import Continuation.Segments
import Continuation.Meaning
import Continuation.AxiomsUsed

/-!
How `bind` of mojisnap keeps the continuation of an operation call, and what applying it costs.

`bind` does not compose the continuation with what follows; it keeps the two as segments
(`Continuation.Segments`), and the segments stand for their composition
(`Continuation.Segments.composed`). Applying them applies the first and leaves the rest as they
are; segments that lean left, as left-nested binds leave them, are first turned to lean right
(`Continuation.Segments.advance`). This is `applied` of src/shared/model/effect.ts.

* `Continuation.composed_of_rotated`: turning keeps what the segments stand for.
* `Continuation.applied_in_steps`: segments are applied in exactly `steps`, however they lean.
* `Continuation.steps_lt_twice_count`: `steps` is less than twice the number of segments, so
  applying costs in proportion to the binds, not to their square.

What is taken on trust:

* that `applied` is this machine: the model has segments that each return at once, the case
  in which the most steps are taken. A segment that performs an operation ends the applying in
  that step, with one join more;
* that the types of the code line up as the model's single type does: in the code what one
  segment gives is what the next takes, and TypeScript checks it;
* the time of a step: the model counts steps, and src/shared/model/effect.bind.pbt.ts runs a
  hundred thousand left-nested binds;
* Lean's kernel, with the axioms `Continuation.AxiomsUsed` lists.

Not in this model: a continuation called twice. The segments are not rewritten, so each call
turns them again; each call is within the bound, and the calls do not share the work.
-/
