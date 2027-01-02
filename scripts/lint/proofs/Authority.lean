import Authority.Term
import Authority.Value
import Authority.Evaluation
import Authority.CapabilityFree
import Authority.PureLayer
import Authority.Conformance
import Authority.CopiedOutcomes
import Authority.EachAssumptionIsNeeded
import Authority.Interpreter
import Authority.AxiomsUsed

/-!
A small core of mojisnap's pure layer, to find out what "the pure layer has no
authority of its own" rests on.

Shape of the statement: Maffeis, Mitchell, Taly, "Object Capabilities and Isolation
of Untrusted JavaScript" (IEEE S&P 2010), Definition 5 (the actions of a term are
bounded by its authority) and Proposition 1 (a term only connects capabilities it
reaches). This is the special case with no heap: a term that holds no capability
performs no action and returns no capability.

What makes each assumption of `Authority.pure_layer_has_no_authority` true of the code:

* `codeNamesNoCapability`         effect/purity, effect/boundary
* `givenIsCapabilityFree`         the runtime: `startProgram` of src/shared/api/tea.ts hands
                                  `update` a copy of each message, made by `copyAsData`; a
                                  wire's `send` only wraps what a view sent (react/wired), so
                                  that is copied too; the first model is made by the pure layer
                                  (`Authority.a_step_has_no_authority_over_copied_messages`).
                                  Held by src/shared/api/tea.test.ts
* `handlerOutcomesCapabilityFree`  the interpreter: `interpret` of src/shared/api/interpret.ts
                                  hands the program a copy of each outcome, made by
                                  `copyAsData`, and the copy holds data alone
                                  (`Authority.pure_layer_has_no_authority_over_copied_outcomes`).
                                  Held by src/shared/api/interpret.test.ts
* `run`                           the model: that `Term` and `Evaluates` say what the code
                                  does is taken on trust, as far as the runs compared by
                                  scripts/lint/shared/conformance.test.mjs do not reach (below)

The copies are made where values cross into `update` and a program. A pure
function that an entrypoint or a view calls directly is handed what they pass, uncopied
(effect/signature reads the declared types of what they pass), and a value can hold more
than its type declares (`Authority.capability_in_an_extra_field_acts`). There the pure
layer must have no way to call what it was handed as data: algebra/casts and
effect/callable.

That claim is not proved. It is held to a table, routes.json: each way found so far of
running a function that sits in data, with what stops it (the type checker, a rule,
oxlint), each way run to show that it reaches the function. meta/routes compares the
table with what the tools report. The ways marked open there run a function without a
call being written (conversion to a string, a getter); no rule stops them, and none of
them runs anything on a copy made by `copyAsData`.

Nothing here proves that the model and the code agree. They are run against each other:
`Authority.evaluate` is the relation as a function (`Authority.evaluate_sound`), and the
`conformance` program prints its runs on every term up to depth 3 and a few deeper ones.
A test of the lint (shared/conformance) writes each term with the real `bind`,
`perform`, `pure` and `handle`, runs it with the real `interpret`, and compares events,
value, and whether the run returned or ended.

Of `handle`, the model has the clause that does not resume (`endWith`, and the `onEnd` of
`handle`) and the return clause (`onReturn`). A clause that resumes once and last is a
function called in place of `perform`, which the model has already. A clause that does
something after it resumes is not in the model, and a clause that resumes more than once
is forbidden (effect/resume).

What is taken on trust:

* that `Term` and `Evaluates` say what the TypeScript of a pure layer does: the model has
  twelve kinds of term, the pure layers use some fifty kinds of syntax, and the test above
  covers the twelve, as that test writes them;
* that `Value.copyAsData` says what `copyAsData` of src/shared/model/data.ts does
  (src/shared/model/data.test.ts and src/shared/model/data.pbt.ts hold it to "data alone,
  or refused");
* the rules themselves, and oxc-parser, which reads the code for them;
* the TypeScript type checker, for the ways of routes.json that only it stops;
* the handlers and entrypoints, which hold the capabilities and are not modelled;
* Lean's kernel, and `propext` where `Authority.AxiomsUsed` lists it.

Not in this model: mutable state, a handler that throws or rejects, time, and the events a
view is handed.
-/
