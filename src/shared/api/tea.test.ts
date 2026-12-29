import { describe, expect, it, vi } from "vitest";
import { noCmd, withCmds, type Transition } from "../model";
import { startProgram } from "./tea";

type Msg = { readonly kind: "Inc" } | { readonly kind: "Noop" } | { readonly kind: "Done" };
type Cmd = { readonly kind: "FollowUp" };

describe("TEA runtime startProgram", () => {
  it("runs init commands, notifies subscribers only on state change, and supports unsubscribe", () => {
    const executed: string[] = [];
    const listener = vi.fn();

    const update = (model: number, msg: Msg): Transition<number, Cmd> => {
      if (msg.kind === "Inc") {
        return withCmds(model + 1, [{ kind: "FollowUp" }]);
      }
      if (msg.kind === "Done") {
        return noCmd(model + 10);
      }
      return noCmd(model);
    };

    const program = startProgram<number, Msg, Cmd>({
      init: withCmds(0, [{ kind: "FollowUp" }]),
      update,
      interpreter: {
        FollowUp: (_cmd, dispatch) => {
          executed.push("FollowUp");
          if (executed.length === 1) {
            dispatch({ kind: "Done" });
          }
        },
      },
    });

    // Init command ran and dispatched Done (0 -> 10)
    expect(program.getState()).toBe(10);
    expect(executed).toEqual(["FollowUp"]);

    const unsubscribe = program.subscribe(listener);

    // Noop keeps same reference -> subscriber is not notified
    program.dispatch({ kind: "Noop" });
    expect(listener).not.toHaveBeenCalled();

    // Inc changes state and executes command
    program.dispatch({ kind: "Inc" });
    expect(program.getState()).toBe(11);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(executed).toEqual(["FollowUp", "FollowUp"]);

    // Unsubscribed listener is not notified on further updates
    unsubscribe();
    program.dispatch({ kind: "Done" });
    expect(program.getState()).toBe(21);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
