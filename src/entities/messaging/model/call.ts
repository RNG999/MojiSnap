import type { OcrResultResponse } from "../../ocr/@x/messaging";
import type { JobId, Kinded, OutcomesOf, Transition } from "../../../shared/model";
import type {
  BackgroundToContentMsg,
  BackgroundToContentResponses,
  BackgroundToOffscreenMsg,
  BackgroundToOffscreenResponses,
  ContentToBackgroundMsg,
  ContentToBackgroundResponses,
  OffscreenToBackgroundMsg,
  OffscreenToBackgroundResponses,
} from "./messages";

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
 * mark, the number of a call could answer with only a part of what the call is owed.
 */
interface ResponseOfCall<in out Response> {
  readonly of: Response;
}

export type Received<Msg extends Kinded, Responses extends OutcomesOf<Msg>> = {
  readonly [K in Msg["kind"]]: Extract<Msg, { readonly kind: K }> & {
    readonly callNo: CallNo<Responses[K]>;
  };
}[Msg["kind"]];

interface ReplyTo<Response> {
  readonly kind: "Reply";
  readonly callNo: CallNo<Response>;
  readonly response: Response;
}

/** The one operation that answers a received message: the response of its kind, under its number. */
export type Reply<Responses> = {
  readonly [K in keyof Responses]: ReplyTo<Responses[K]>;
}[keyof Responses];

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

type ReceivedAs<
  Msg extends Kinded,
  Responses extends OutcomesOf<Msg>,
  K extends Msg["kind"],
> = Extract<Received<Msg, Responses>, { readonly kind: K }>;

function numbered<Msg extends Kinded, Responses extends OutcomesOf<Msg>, K extends Msg["kind"]>(
  msg: Msg,
  callNo: string,
): ReceivedAs<Msg, Responses, K> {
  return { ...msg, callNo } as ReceivedAs<Msg, Responses, K>;
}

/*
 * A message as its receiver takes it. `fresh` numbers one that does not come with a number of
 * its sender's; a request to run or to capture comes with its job.
 */

export function receivedBackgroundToOffscreenMsg<K extends BackgroundToOffscreenMsg["kind"]>(
  msg: Extract<BackgroundToOffscreenMsg, { readonly kind: K }>,
  fresh: string,
): ReceivedAs<BackgroundToOffscreenMsg, BackgroundToOffscreenResponses, K> {
  const sent: BackgroundToOffscreenMsg = msg;
  return numbered<BackgroundToOffscreenMsg, BackgroundToOffscreenResponses, K>(
    sent,
    sent.kind === "ocr:run" ? jobCallNo(sent.jobId) : `request:${fresh}`,
  );
}

export function receivedContentToBackgroundMsg<K extends ContentToBackgroundMsg["kind"]>(
  msg: Extract<ContentToBackgroundMsg, { readonly kind: K }>,
  fresh: string,
): ReceivedAs<ContentToBackgroundMsg, ContentToBackgroundResponses, K> {
  const sent: ContentToBackgroundMsg = msg;
  return numbered<ContentToBackgroundMsg, ContentToBackgroundResponses, K>(
    sent,
    sent.kind === "ocr:capture" ? jobCallNo(sent.jobId) : `request:${fresh}`,
  );
}

export function receivedOffscreenToBackgroundMsg<K extends OffscreenToBackgroundMsg["kind"]>(
  msg: Extract<OffscreenToBackgroundMsg, { readonly kind: K }>,
  fresh: string,
): ReceivedAs<OffscreenToBackgroundMsg, OffscreenToBackgroundResponses, K> {
  return numbered<OffscreenToBackgroundMsg, OffscreenToBackgroundResponses, K>(
    msg,
    `request:${fresh}`,
  );
}

export function receivedBackgroundToContentMsg<K extends BackgroundToContentMsg["kind"]>(
  msg: Extract<BackgroundToContentMsg, { readonly kind: K }>,
  fresh: string,
): ReceivedAs<BackgroundToContentMsg, BackgroundToContentResponses, K> {
  return numbered<BackgroundToContentMsg, BackgroundToContentResponses, K>(msg, `request:${fresh}`);
}
