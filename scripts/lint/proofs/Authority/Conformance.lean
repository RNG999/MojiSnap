import Authority.CopiedAnswers
import Authority.Interpreter

/-! Runs of the model, printed so that the real interpreter can be run on the same terms
and compared (conformance.json). -/

namespace Authority

/-- The handler of the printed runs: its answers are data, a function, or a capability,
depending on what it is handed. -/
def conformanceHandler : Value → Value
  | .number n => .pair (.number n) (.number (n + 1))
  | .pair left _ => left
  | other => other

/-- The world of the printed runs: calling a capability returns its argument. -/
def conformanceWorld : Nat → Value → Value := fun _ argument => argument

/-- Every closed term up to the given depth, over `bound` variables. -/
def termsUpTo (bound : Nat) : Nat → List Term
  | 0 => []
  | depth + 1 =>
    let inner := termsUpTo bound depth
    let pairs := inner.flatMap fun left => inner.map fun right => (left, right)
    [.number 1, .ambientCapability 0] ++ (List.range bound).map .reference
      ++ (termsUpTo (bound + 1) depth).map .function
      ++ inner.flatMap (fun whole => [.first whole, .second whole, .perform whole])
      ++ pairs.flatMap fun (left, right) =>
        [.apply left right, .pair left right, .callCapability left right]

/-- Deeper terms than `termsUpTo` reaches, one for each shape the theorems speak of. -/
def chosenTerms : List Term :=
  [ .callCapability (.second (.perform (.pair (.pair (.number 1) (.ambientCapability 0))
      (.number 1)))) (.number 1),
    .apply (.function (.pair (.perform (.reference 0)) (.perform (.first (.perform
      (.reference 0)))))) (.number 1),
    .apply (.perform (.function (.perform (.reference 0)))) (.number 1),
    .first (.perform (.pair (.perform (.number 1)) (.perform (.function (.reference 0))))),
    .apply (.apply (.function (.function (.pair (.reference 1) (.perform (.reference 0)))))
      (.perform (.number 1))) (.second (.perform (.number 1))) ]

/-- The term as JSON. -/
def Term.toJson : Term → String
  | .reference index => s!"[\"reference\",{index}]"
  | .number n => s!"[\"number\",{n}]"
  | .ambientCapability name => s!"[\"capability\",{name}]"
  | .function body => s!"[\"function\",{body.toJson}]"
  | .apply callee argument => s!"[\"apply\",{callee.toJson},{argument.toJson}]"
  | .pair left right => s!"[\"pair\",{left.toJson},{right.toJson}]"
  | .first whole => s!"[\"first\",{whole.toJson}]"
  | .second whole => s!"[\"second\",{whole.toJson}]"
  | .callCapability target argument => s!"[\"call\",{target.toJson},{argument.toJson}]"
  | .perform operation => s!"[\"perform\",{operation.toJson}]"

/-- The value as JSON. A function is printed as the fact that it is one. -/
def Value.toJson : Value → String
  | .number n => toString n
  | .capability name => s!"\{\"capability\":{name}}"
  | .pair left right => s!"[{left.toJson},{right.toJson}]"
  | .closure _ _ => "\"function\""

/-- The event as JSON. -/
def Event.toJson : Event → String
  | .calledDirectly name argument => s!"[\"called\",{name},{argument.toJson}]"
  | .handedToHandler operation => s!"[\"handed\",{operation.toJson}]"

/-- Whether the interpreter refuses the answer to this event, which ends the real run. -/
def Event.isRefused : Event → Bool
  | .handedToHandler operation => ((conformanceHandler operation).copyAsData).isNone
  | .calledDirectly _ _ => false

/-- The events up to and including the first whose answer is refused. -/
def untilRefused : List Event → List Event
  | [] => []
  | event :: later => if event.isRefused then [event] else event :: untilRefused later

/-- One run as JSON: the term, the events of the real run, and its value, or `null` for
the value when the real run ends at a refused answer. `none` if the term does not run. -/
def caseJson (term : Term) : Option String :=
  match evaluate (answersCopied conformanceHandler) conformanceWorld 64 .empty term with
  | none => none
  | some (value, events) =>
    let value := if events.any Event.isRefused then "null" else value.toJson
    let events := ",".intercalate ((untilRefused events).map Event.toJson)
    some s!"\{\"term\":{term.toJson},\"value\":{value},\"events\":[{events}]}"

end Authority

/-- Prints the runs. -/
def main : IO Unit :=
  let cases := (Authority.termsUpTo 0 3 ++ Authority.chosenTerms).filterMap Authority.caseJson
  IO.println s!"[\n{",\n".intercalate cases}\n]"
