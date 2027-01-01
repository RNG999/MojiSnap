import Authority.Value

/-! How a term runs, and what the outside world sees happen. -/

namespace Authority

/-- What the outside world sees happen. -/
inductive Event where
  /-- A capability was called by the pure layer itself. -/
  | calledDirectly : Nat → Value → Event
  /-- An operation reached the handler. -/
  | handedToHandler : Value → Event

/-- `Evaluates handler capabilityResult environment term value events`: the term runs to
the value, and the events happen in that order. `handler` outcomes an operation, and
`capabilityResult` is what calling a capability returns. -/
inductive Evaluates (handler : Value → Value) (capabilityResult : Nat → Value → Value) :
    Environment → Term → Value → List Event → Prop where
  /-- A variable is looked up. -/
  | reference :
      environment.lookup index = some value →
      Evaluates handler capabilityResult environment (.reference index) value []
  /-- A number is itself. -/
  | number : Evaluates handler capabilityResult environment (.number n) (.number n) []
  /-- A capability named in the code is at hand. -/
  | ambientCapability :
      Evaluates handler capabilityResult environment (.ambientCapability name)
        (.capability name) []
  /-- A function closes over its environment. -/
  | function :
      Evaluates handler capabilityResult environment (.function body)
        (.closure environment body) []
  /-- The function, then the argument, then the body. -/
  | apply :
      Evaluates handler capabilityResult environment callee (.closure closedOver body)
        calleeEvents →
      Evaluates handler capabilityResult environment argument argumentValue argumentEvents →
      Evaluates handler capabilityResult (.bind argumentValue closedOver) body value
        bodyEvents →
      Evaluates handler capabilityResult environment (.apply callee argument) value
        (calleeEvents ++ argumentEvents ++ bodyEvents)
  /-- The left part, then the right part. -/
  | pair :
      Evaluates handler capabilityResult environment left leftValue leftEvents →
      Evaluates handler capabilityResult environment right rightValue rightEvents →
      Evaluates handler capabilityResult environment (.pair left right)
        (.pair leftValue rightValue) (leftEvents ++ rightEvents)
  /-- The first part of a pair. -/
  | first :
      Evaluates handler capabilityResult environment whole (.pair leftValue rightValue) events →
      Evaluates handler capabilityResult environment (.first whole) leftValue events
  /-- The second part of a pair. -/
  | second :
      Evaluates handler capabilityResult environment whole (.pair leftValue rightValue) events →
      Evaluates handler capabilityResult environment (.second whole) rightValue events
  /-- A capability is called, and the world sees it. -/
  | callCapability :
      Evaluates handler capabilityResult environment target (.capability name)
        targetEvents →
      Evaluates handler capabilityResult environment argument argumentValue argumentEvents →
      Evaluates handler capabilityResult environment (.callCapability target argument)
        (capabilityResult name argumentValue)
        (targetEvents ++ argumentEvents ++ [.calledDirectly name argumentValue])
  /-- An operation is handed to the handler, and its outcome is the value. -/
  | perform :
      Evaluates handler capabilityResult environment operation operationValue events →
      Evaluates handler capabilityResult environment (.perform operation)
        (handler operationValue) (events ++ [.handedToHandler operationValue])

end Authority
