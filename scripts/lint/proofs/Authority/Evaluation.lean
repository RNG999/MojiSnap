import Authority.Value

/-! How a term runs, and what the outside world sees happen. -/

namespace Authority

/-- What the outside world sees happen. -/
inductive Event where
  /-- A capability was called by the pure layer itself. -/
  | calledDirectly : Nat → Value → Event
  /-- An operation reached the handler. -/
  | handedToHandler : Value → Event

/-- How a run comes to its end. -/
inductive Outcome where
  /-- The term ran to a value. -/
  | returned : Value → Outcome
  /-- The term ended the handled program around it, with a value. -/
  | ended : Value → Outcome

/-- The value a run came to, either way. -/
def Outcome.value : Outcome → Value
  | .returned value => value
  | .ended value => value

/-- `Evaluates handler capabilityResult environment term outcome events`: the term runs to
the outcome, and the events happen in that order. `handler` outcomes an operation, and
`capabilityResult` is what calling a capability returns. Where a part of a term ends, the
parts after it do not run, and the term ends with the same value. -/
inductive Evaluates (handler : Value → Value) (capabilityResult : Nat → Value → Value) :
    Environment → Term → Outcome → List Event → Prop where
  /-- A variable is looked up. -/
  | reference :
      environment.lookup index = some value →
      Evaluates handler capabilityResult environment (.reference index) (.returned value) []
  /-- A number is itself. -/
  | number :
      Evaluates handler capabilityResult environment (.number n) (.returned (.number n)) []
  /-- A capability named in the code is at hand. -/
  | ambientCapability :
      Evaluates handler capabilityResult environment (.ambientCapability name)
        (.returned (.capability name)) []
  /-- A function closes over its environment. -/
  | function :
      Evaluates handler capabilityResult environment (.function body)
        (.returned (.closure environment body)) []
  /-- The function, then the argument, then the body, whose outcome is the outcome. -/
  | apply :
      Evaluates handler capabilityResult environment callee
        (.returned (.closure closedOver body)) calleeEvents →
      Evaluates handler capabilityResult environment argument (.returned argumentValue)
        argumentEvents →
      Evaluates handler capabilityResult (.bind argumentValue closedOver) body outcome
        bodyEvents →
      Evaluates handler capabilityResult environment (.apply callee argument) outcome
        (calleeEvents ++ argumentEvents ++ bodyEvents)
  /-- The function ends. -/
  | applyCalleeEnds :
      Evaluates handler capabilityResult environment callee (.ended final) events →
      Evaluates handler capabilityResult environment (.apply callee argument) (.ended final)
        events
  /-- The function, then the argument, which ends. -/
  | applyArgumentEnds :
      Evaluates handler capabilityResult environment callee
        (.returned (.closure closedOver body)) calleeEvents →
      Evaluates handler capabilityResult environment argument (.ended final) argumentEvents →
      Evaluates handler capabilityResult environment (.apply callee argument) (.ended final)
        (calleeEvents ++ argumentEvents)
  /-- The left part, then the right part. -/
  | pair :
      Evaluates handler capabilityResult environment left (.returned leftValue) leftEvents →
      Evaluates handler capabilityResult environment right (.returned rightValue)
        rightEvents →
      Evaluates handler capabilityResult environment (.pair left right)
        (.returned (.pair leftValue rightValue)) (leftEvents ++ rightEvents)
  /-- The left part ends. -/
  | pairLeftEnds :
      Evaluates handler capabilityResult environment left (.ended final) events →
      Evaluates handler capabilityResult environment (.pair left right) (.ended final) events
  /-- The left part, then the right part, which ends. -/
  | pairRightEnds :
      Evaluates handler capabilityResult environment left (.returned leftValue) leftEvents →
      Evaluates handler capabilityResult environment right (.ended final) rightEvents →
      Evaluates handler capabilityResult environment (.pair left right) (.ended final)
        (leftEvents ++ rightEvents)
  /-- The first part of a pair. -/
  | first :
      Evaluates handler capabilityResult environment whole
        (.returned (.pair leftValue rightValue)) events →
      Evaluates handler capabilityResult environment (.first whole) (.returned leftValue)
        events
  /-- What the first part would be taken of ends. -/
  | firstEnds :
      Evaluates handler capabilityResult environment whole (.ended final) events →
      Evaluates handler capabilityResult environment (.first whole) (.ended final) events
  /-- The second part of a pair. -/
  | second :
      Evaluates handler capabilityResult environment whole
        (.returned (.pair leftValue rightValue)) events →
      Evaluates handler capabilityResult environment (.second whole) (.returned rightValue)
        events
  /-- What the second part would be taken of ends. -/
  | secondEnds :
      Evaluates handler capabilityResult environment whole (.ended final) events →
      Evaluates handler capabilityResult environment (.second whole) (.ended final) events
  /-- A capability is called, and the world sees it. -/
  | callCapability :
      Evaluates handler capabilityResult environment target (.returned (.capability name))
        targetEvents →
      Evaluates handler capabilityResult environment argument (.returned argumentValue)
        argumentEvents →
      Evaluates handler capabilityResult environment (.callCapability target argument)
        (.returned (capabilityResult name argumentValue))
        (targetEvents ++ argumentEvents ++ [.calledDirectly name argumentValue])
  /-- What would be called ends. -/
  | callTargetEnds :
      Evaluates handler capabilityResult environment target (.ended final) events →
      Evaluates handler capabilityResult environment (.callCapability target argument)
        (.ended final) events
  /-- The capability, then the argument, which ends: the capability is not called. -/
  | callArgumentEnds :
      Evaluates handler capabilityResult environment target (.returned (.capability name))
        targetEvents →
      Evaluates handler capabilityResult environment argument (.ended final) argumentEvents →
      Evaluates handler capabilityResult environment (.callCapability target argument)
        (.ended final) (targetEvents ++ argumentEvents)
  /-- An operation is handed to the handler, and its outcome is the value. -/
  | perform :
      Evaluates handler capabilityResult environment operation (.returned operationValue)
        events →
      Evaluates handler capabilityResult environment (.perform operation)
        (.returned (handler operationValue)) (events ++ [.handedToHandler operationValue])
  /-- The operation ends: nothing is handed to the handler. -/
  | performEnds :
      Evaluates handler capabilityResult environment operation (.ended final) events →
      Evaluates handler capabilityResult environment (.perform operation) (.ended final)
        events
  /-- The program ends with a value. The handler is handed nothing: the world does not see
  it. -/
  | endWith :
      Evaluates handler capabilityResult environment final (.returned finalValue) events →
      Evaluates handler capabilityResult environment (.endWith final) (.ended finalValue)
        events
  /-- What the program would end with ends first. -/
  | endWithEnds :
      Evaluates handler capabilityResult environment final (.ended earlier) events →
      Evaluates handler capabilityResult environment (.endWith final) (.ended earlier) events
  /-- The body returns, and `onReturn` goes on with its value. -/
  | handleReturned :
      Evaluates handler capabilityResult environment body (.returned bodyValue) bodyEvents →
      Evaluates handler capabilityResult (.bind bodyValue environment) onReturn outcome
        laterEvents →
      Evaluates handler capabilityResult environment (.handle body onReturn onEnd) outcome
        (bodyEvents ++ laterEvents)
  /-- The body ends, and `onEnd` goes on with what it ended with. -/
  | handleEnded :
      Evaluates handler capabilityResult environment body (.ended final) bodyEvents →
      Evaluates handler capabilityResult (.bind final environment) onEnd outcome
        laterEvents →
      Evaluates handler capabilityResult environment (.handle body onReturn onEnd) outcome
        (bodyEvents ++ laterEvents)

end Authority
