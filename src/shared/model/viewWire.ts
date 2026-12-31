import type { Dispatch } from "./tea";

/**
 * How a view is joined to what holds it: what to show it, and what its own messages mean there.
 * The two functions are a morphism of polynomials (Spivak, "Poly", arXiv:2005.01894v2, section
 * 2.2), so wires need meet no law beyond being functions. The names are ours.
 */
export interface ViewWire<State, Msg, Props, Own> {
  readonly show: (state: State) => Props;
  readonly send: (state: State, own: Own) => Msg;
}

/** The dispatch a view is handed: its own messages, sent on as the holder's. */
export function relayDispatch<Msg, Own>(
  dispatch: Dispatch<Msg>,
  send: (own: Own) => Msg,
): Dispatch<Own> {
  const relayed = (own: Own): void => {
    dispatch(send(own));
  };
  return relayed as Dispatch<Own>;
}
