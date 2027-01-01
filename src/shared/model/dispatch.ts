declare const dispatchBrand: unique symbol;

/** The one capability a view is handed. Only startProgram makes one. */
export type Dispatch<Msg> = ((msg: Msg) => void) & { readonly [dispatchBrand]: true };

/**
 * The dispatch a view is handed: its own messages, sent on as the holder's. Dispatch is a
 * contravariant functor and this is its map, so it adds nothing to what `dispatch` does.
 */
export function relayDispatch<Msg, Own>(
  dispatch: Dispatch<Msg>,
  send: (own: Own) => Msg,
): Dispatch<Own> {
  const relayed = (own: Own): void => {
    dispatch(send(own));
  };
  return relayed as Dispatch<Own>;
}
