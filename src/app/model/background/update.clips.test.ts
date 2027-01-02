import { assert, expect, it } from "vitest";
import {
  contentToBackground,
  receivedMsg,
  type ContentToBackgroundRequest,
} from "../../../entities/messaging";
import { isOwnSender } from "../../../shared/api";
import { asClipId, just } from "../../../shared/model";
import type { BackgroundCmd } from "./cmd";
import { INITIAL_BACKGROUND_MODEL } from "./state";
import { updateBackground } from "./update";

const id = asClipId("c1");
const ownSender = { id: "x" };
assert(isOwnSender(ownSender, { id: "x" }));
const OWN = ownSender;

function cmdsFor(request: ContentToBackgroundRequest): readonly BackgroundCmd[] {
  const msg = receivedMsg(contentToBackground, request, "r1", OWN);
  const from = { tabId: just(1), windowId: just(1) };
  return updateBackground(INITIAL_BACKGROUND_MODEL, { kind: "Content", msg, from })[1];
}

const replied = (ok: boolean) => ({ kind: "Reply", callNo: "request:r1", response: { ok } });

it("stores an edit and a revert of a clip, and refuses an edit to nothing", () => {
  expect(cmdsFor({ kind: "clips:edit", id, text: "t" })).toEqual([
    { kind: "EditClip", id, text: "t" },
    replied(true),
  ]);
  expect(cmdsFor({ kind: "clips:revertToExtracted", id })).toEqual([
    { kind: "RevertClipToExtracted", id },
    replied(true),
  ]);
  expect(cmdsFor({ kind: "clips:edit", id, text: "" })).toEqual([replied(false)]);
});
