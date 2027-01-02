declare const checkedSender: unique symbol;

/** The sender of a message, checked to be this extension. Only the guards of shared/api mark one. */
export interface OwnSender {
  readonly [checkedSender]: "extension" | "offscreen";
}

/** The sender of a message, checked to be the offscreen document of this extension. */
export interface OffscreenSender extends OwnSender {
  readonly [checkedSender]: "offscreen";
}

/** The checked sender a channel takes its messages from, by where the channel starts. */
export interface SenderFrom {
  readonly extension: OwnSender;
  readonly offscreen: OffscreenSender;
}
