type SendResponse = (response: unknown) => void;

export interface NeedsCalls {
  readonly pendingCalls: Map<string, SendResponse>;
}

/**
 * Holds `sendResponse` until the call is replied to, and hands its message on. A number that is
 * already waiting is refused (false) and nothing is handed on, so a second message under it
 * cannot take the place of the first.
 */
export function acceptCall(
  { pendingCalls }: NeedsCalls,
  callNo: string,
  sendResponse: SendResponse,
  handOn: () => void,
): boolean {
  if (pendingCalls.has(callNo)) {
    return false;
  }
  pendingCalls.set(callNo, sendResponse);
  handOn();
  return true;
}

/** Sends the response of a call once; a number that is not waiting is passed over. */
export function replyToCall(
  { pendingCalls }: NeedsCalls,
  { callNo, response }: { readonly callNo: string; readonly response: unknown },
): void {
  const sendResponse = pendingCalls.get(callNo);
  pendingCalls.delete(callNo);
  sendResponse?.(response);
}
