import Authority.Term

/-! What a term evaluates to, and what its variables stand for. -/

namespace Authority

mutual
  /-- Values. -/
  inductive Value where
    /-- A number. -/
    | number : Nat → Value
    /-- A capability: the thing that, when called, acts on the world. -/
    | capability : Nat → Value
    /-- A pair. -/
    | pair : Value → Value → Value
    /-- A function together with what it closed over. -/
    | closure : Environment → Term → Value
  /-- What the variables of a term stand for, innermost first. -/
  inductive Environment where
    /-- No variable is bound. -/
    | empty : Environment
    /-- One more variable is bound. -/
    | bind : Value → Environment → Environment
end

/-- The value a variable stands for. -/
def Environment.lookup : Environment → Nat → Option Value
  | .empty, _ => none
  | .bind value _, 0 => some value
  | .bind _ outer, index + 1 => outer.lookup index

end Authority
