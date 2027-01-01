import Authority.Term
import Authority.Value
import Authority.Evaluation
import Authority.CapabilityFree
import Authority.PureLayer
import Authority.EachAssumptionIsNeeded
import Authority.AxiomsUsed

/-!
A small core of mojisnap's pure layer, to find out what "the pure layer has no
authority of its own" rests on.

Shape of the statement: Maffeis, Mitchell, Taly, "Object Capabilities and Isolation
of Untrusted JavaScript" (IEEE S&P 2010), Definition 5 (the actions of a term are
bounded by its authority) and Proposition 1 (a term only connects capabilities it
reaches). This is the special case with no heap: a term that holds no capability
performs no action and returns no capability.

Which rule stands for which assumption of `Authority.pure_layer_has_no_authority`:

* `codeNamesNoCapability`         effect/purity, effect/boundary
* `givenIsCapabilityFree`         effect/signature, on the declared types
* `handlerAnswersCapabilityFree`  effect/signature, on the declared types

The rules read declared types, the assumptions are about values. A value can hold more
than its type declares (`Authority.capability_in_an_extra_field_acts`), so the pure
layer must also have no way to call what it was handed as data: algebra/casts and
effect/callable.

Not in this model: mutable state, exceptions, time, and the events a view is handed.
-/
