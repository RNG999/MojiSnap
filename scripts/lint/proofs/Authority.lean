import Authority.Term
import Authority.Value
import Authority.Evaluation
import Authority.CapabilityFree
import Authority.PureLayer
import Authority.Conformance
import Authority.CopiedAnswers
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
* `givenIsCapabilityFree`         effect/signature, on the declared types
* `handlerAnswersCapabilityFree`  the interpreter: `interpretAsync` hands the program a copy
                                  of each answer, made by `copyAsData`, and the copy holds
                                  data alone (`Authority.pure_layer_has_no_authority_over_copied_answers`)

For what the code is given (a model, a message) the rules read declared types, while the
assumption is about values. A value can hold more than its type declares
(`Authority.capability_in_an_extra_field_acts`), so the pure layer must also have no way
to call what it was handed as data: algebra/casts and effect/callable.

That claim is not proved. It is held to a table, routes.json: each way found so far of
running a function that sits in data, with what stops it (the type checker, a rule,
oxlint), each way run to show that it reaches the function. meta/routes compares the
table with what the tools report. The ways marked open there run a function without a
call being written (conversion to a string, a getter); no rule stops them, and none of
them runs anything on a copy made by `copyAsData`.

Nothing here proves that the model and the code agree. They are run against each other:
`Authority.evaluate` is the relation as a function (`Authority.evaluate_sound`), and the
`conformance` program prints its runs on every term up to depth 3 and a few deeper ones.
A test of the lint (shared/conformance) writes each term with the real `flatMap`,
`perform` and `pure`, runs it with the real `interpretAsync`, and compares events and value.

What is taken on trust:

* that `Term` and `Evaluates` say what the TypeScript of a pure layer does: the model has
  ten kinds of term, the pure layers use some fifty kinds of syntax, and the test above
  covers the ten, as that test writes them;
* that `Value.copyAsData` says what `copyAsData` of src/shared/model/data.ts does (its
  own tests hold it to "data alone, or refused");
* the rules themselves, and oxc-parser, which reads the code for them;
* the TypeScript type checker, for the ways of routes.json that only it stops;
* the handlers and entrypoints, which hold the capabilities and are not modelled;
* Lean's kernel, and `propext` where `Authority.AxiomsUsed` lists it.

Not in this model: mutable state, exceptions, time, and the events a view is handed.
-/
