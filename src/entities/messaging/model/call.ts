import type { OcrResultResponse } from "../../ocr/@x/messaging";
import {
  isJobId,
  type JobId,
  type Kinded,
  type OpOf,
  type OutcomeOf,
  type SenderFrom,
  type SignatureOf,
  type Transition,
} from "../../../shared/model";
import type { Channel } from "./messages";

declare const responseOfCall: unique symbol;

/**
 * Names one received message, so that its response can be sent later and from elsewhere. Where
 * the sender already numbers its calls, that number is used (Ahman & Pretnar, "Asynchronous
 * Effects", POPL 2021, section 5.3: `call : A × int` and `result : B × int`).
 */
export type CallNo<Response> = string & {
  readonly [responseOfCall]: ResponseOfCall<Response>;
};

/**
 * Marked invariant, so that a number stands for exactly the response of its kind: without the
 * mark, the number of a call could reply with only a part of what the call is owed.
 */
interface ResponseOfCall<in out Response> {
  readonly of: Response;
}

/** A message of a channel as its receiver takes it: under the number its response goes by. */
export type Received<S extends SignatureOf<S>, K extends keyof S & string = keyof S & string> = {
  readonly [P in K]: OpOf<S, P> & { readonly callNo: CallNo<OutcomeOf<S, P>> };
}[K];

interface ReplyTo<Response> {
  readonly kind: "Reply";
  readonly callNo: CallNo<Response>;
  readonly response: Response;
}

/** The one operation that replies to a received message: the response of its kind, under its number. */
export type Reply<S extends SignatureOf<S>> = {
  readonly [K in keyof S & string]: ReplyTo<OutcomeOf<S, K>>;
}[keyof S & string];

/** The transition, and after its commands the response of the call. */
export function withReply<Model, Cmd extends Kinded, Response>(
  [model, cmds]: Transition<Model, Cmd>,
  callNo: CallNo<Response>,
  response: Response,
): Transition<Model, Cmd | ReplyTo<Response>> {
  return [model, [...cmds, { kind: "Reply", callNo, response }]];
}

export function jobCallNo(jobId: JobId): CallNo<OcrResultResponse> {
  return `job:${jobId}` as CallNo<OcrResultResponse>;
}

/**
 * A message as its receiver takes it. `fresh` numbers one that does not come with a number of
 * its sender's; a request to run or to capture comes with its job. It takes the sender, checked to
 * be where the channel starts, so that no message is received from anyone else.
 */
export function receivedMsg<
  S extends SignatureOf<S>,
  K extends keyof S & string,
  From extends keyof SenderFrom,
>(
  channel: Channel<S, From>,
  msg: NoInfer<OpOf<S>> & { readonly kind: K },
  fresh: string,
  _sender: SenderFrom[From],
): Received<S, K> {
  const jobId: unknown = "jobId" in msg ? msg.jobId : undefined;
  const jobKinds: readonly string[] = channel.jobKinds;
  const ofJob = jobKinds.includes(msg.kind) && isJobId(jobId);
  const callNo = ofJob ? jobCallNo(jobId) : `request:${fresh}`;
  return { ...msg, callNo } as Received<S, K>;
}
