import {
  isContextInvalidatedError,
  safeSendRuntimeMessage,
  settle,
  type RuntimeMessaging,
} from "../../shared/api";
import { err, type Maybe, type OpOf, type OutcomeOf, type SignatureOf } from "../../shared/model";
import { parseResponse, type Channel, type SendFailure } from "../../entities/messaging";

/** Gives nothing() when the answer is not the response of the kind of the message. */
export function sendMsg<S extends SignatureOf<S>, K extends keyof S & string>(
  channel: Channel<S>,
  chrome: RuntimeMessaging<OpOf<S>>,
  msg: NoInfer<OpOf<S>> & { readonly kind: K },
): Promise<Maybe<OutcomeOf<S, K>>> {
  return chrome.runtime.sendMessage(msg).then((raw) => parseResponse(channel, msg.kind, raw));
}

/** Why a message did not go out, read off the error message. */
export function sendFailure(message: string): SendFailure {
  return { message, contextInvalidated: isContextInvalidatedError(message) };
}

interface NeedsChannel<S extends SignatureOf<S>> {
  readonly chrome: RuntimeMessaging<OpOf<S>>;
}

/** The handler of the messages of a channel that its sender waits on. */
export function askChannel<S extends SignatureOf<S>>(channel: Channel<S>) {
  return <K extends keyof S & string>(msg: OpOf<S, K>, { chrome }: NeedsChannel<S>) =>
    settle(() => sendMsg<S, K>(channel, chrome, msg)).then((sent) =>
      sent.ok ? sent : err(sendFailure(sent.error)),
    );
}

/** The handler of the messages of a channel that its sender does not wait on. */
export function tellChannel<S extends SignatureOf<S>>(_channel: Channel<S>) {
  return <K extends keyof S & string>(msg: OpOf<S, K>, { chrome }: NeedsChannel<S>): undefined => {
    safeSendRuntimeMessage(chrome, msg);
  };
}
