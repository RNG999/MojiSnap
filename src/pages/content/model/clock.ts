import { withCmds, type Transition } from "../../../shared/model";
import type { ContentCmd } from "./cmd";
import type { ContentModel } from "./state";

const CLOCK_TICK_MS = 10_000;

export function clockTicked(
  model: ContentModel,
  now: number,
): Transition<ContentModel, ContentCmd> {
  return withCmds(
    { ...model, now },
    model.panel.kind === "clipboard" ? [{ kind: "WatchClock", afterMs: CLOCK_TICK_MS }] : [],
  );
}

/** The clock is watched while the clipboard panel is open, starting the moment it opens. */
export function watchClockOnOpen(
  before: ContentModel,
  [next, cmds]: Transition<ContentModel, ContentCmd>,
): Transition<ContentModel, ContentCmd> {
  const opened = next.panel.kind === "clipboard" && before.panel.kind !== "clipboard";
  return opened ? [next, [...cmds, { kind: "WatchClock", afterMs: 0 }]] : [next, cmds];
}
