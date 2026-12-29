import type { OffscreenToBgMsg } from "../messages";

export type OffscreenCmd = {
  readonly kind: "SendProgressToBg";
  readonly message: OffscreenToBgMsg;
};
