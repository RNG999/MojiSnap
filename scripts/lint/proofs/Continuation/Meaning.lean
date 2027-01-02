import Continuation.Segments

/-! What segments stand for, and that turning them keeps it. -/

namespace Continuation

variable {M : Type → Type} [Monad M] [LawfulMonad M] {A : Type}

/-- What segments stand for: the segments composed, first to last. -/
def Segments.composed : Segments (A → M A) → A → M A
  | .one segment => segment
  | .joined first rest => fun a => first.composed a >>= rest.composed

/-- Segments turned to lean right stand for what they stood for. -/
theorem composed_of_rotated (head middle rest : Segments (A → M A)) :
    (Segments.joined (.joined head middle) rest).composed
      = (Segments.joined head (.joined middle rest)).composed := by
  funext a
  simp [Segments.composed, bind_assoc]

end Continuation
