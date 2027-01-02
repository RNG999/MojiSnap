import { describe, expect, it, vi } from "vitest";
import {
  bind,
  just,
  noCmd,
  nothing,
  perform,
  pure,
  withCmds,
  type Effect,
  type Maybe,
  type OpOf,
  type Transition,
} from "../model";
import { relayDispatch } from "../model";
import { runCmdPrograms, startProgram } from "./tea";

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
      run: (_cmd, dispatch) => {
        executed.push("FollowUp");
        if (executed.length === 1) {
          dispatch({ kind: "Done" });
        }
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

  it("runs a command as a program on handlers that read the environment, and dispatches the message it ends with", async () => {
    interface Sig {
      readonly Read: { readonly in: Record<never, never>; readonly out: number };
      readonly Log: { readonly in: { readonly line: string }; readonly out: undefined };
    }
    const toProgram = (cmd: Cmd): Effect<Sig, Maybe<Msg>> =>
      bind(perform<Sig, "Read">({ kind: "Read" }), (n) =>
        bind(perform<Sig, "Log">({ kind: "Log", line: `${cmd.kind} read ${n}` }), () =>
          pure(n > 0 ? just<Msg>({ kind: "Done" }) : nothing()),
        ),
      );
    const logged: string[] = [];
    const env = { source: 7, lines: logged };
    const handlers = {
      Read: (_op: OpOf<Sig, "Read">, { source }: { readonly source: number }) =>
        Promise.resolve(source),
      Log: (op: OpOf<Sig, "Log">, { lines }: { readonly lines: string[] }) => {
        lines.push(op.line);
        return Promise.resolve(undefined);
      },
    };

    const program = startProgram<number, Msg, Cmd>({
      init: withCmds(0, [{ kind: "FollowUp" }]),
      update: (model, msg) => noCmd(msg.kind === "Done" ? model + 10 : model),
      run: runCmdPrograms(toProgram, () => () => pure(nothing()), handlers, env),
    });

    await vi.waitFor(() => expect(program.getState()).toBe(10));
    expect(env.lines).toEqual(["FollowUp read 7"]);
  });
});

describe("a command whose program a handler stops", () => {
  interface Sig {
    readonly Step: { readonly in: { readonly name: string }; readonly out: undefined };
  }
  type EndMsg = { readonly kind: "Ended" } | { readonly kind: "Killed"; readonly signal: string };
  type GoCmd = { readonly kind: "Go" };
  const step = (name: string) => perform<Sig, "Step">({ kind: "Step", name });
  const toProgram = (): Effect<Sig, Maybe<EndMsg>> =>
    bind(step("first"), () => bind(step("second"), () => pure(just<EndMsg>({ kind: "Ended" }))));
  const whenKilled = (signal: string) => (): Effect<Sig, Maybe<EndMsg>> =>
    bind(step("cleanup"), () => pure(just<EndMsg>({ kind: "Killed", signal })));

  async function runWith(rejecting: readonly string[]) {
    const steps: string[] = [];
    const handlers = {
      Step: ({ name }: OpOf<Sig, "Step">) => {
        steps.push(name);
        return rejecting.includes(name) ? Promise.reject(new Error(`${name} broke`)) : undefined;
      },
    };
    const program = startProgram<readonly EndMsg[], EndMsg, GoCmd>({
      init: withCmds([], [{ kind: "Go" }]),
      update: (got, msg) => noCmd([...got, msg]),
      run: runCmdPrograms(toProgram, whenKilled, handlers, undefined),
    });
    await new Promise((resolve) => setTimeout(resolve, 5));
    return { steps, got: program.getState() };
  }

  it("ends with the message of its own program when no handler stops it", async () => {
    expect(await runWith([])).toEqual({ steps: ["first", "second"], got: [{ kind: "Ended" }] });
  });

  it("runs the program for a killed command once, in place of the rest, and ends with its message", async () => {
    expect(await runWith(["second"])).toEqual({
      steps: ["first", "second", "cleanup"],
      got: [{ kind: "Killed", signal: "second broke" }],
    });
  });

  it("does nothing more when the program for a killed command is stopped as well", async () => {
    expect(await runWith(["first", "cleanup"])).toEqual({ steps: ["first", "cleanup"], got: [] });
  });
});

describe("what a program is handed as a message", () => {
  type Note = { readonly kind: "Note"; readonly text: string };
  const REFUSAL = "a message that holds something other than data was dispatched";
  const keepLast = () =>
    startProgram<readonly Note[], Note, never>({
      init: noCmd([]),
      update: (_notes, note) => noCmd([note]),
      run: () => undefined,
    });

  it("is a copy that holds data alone", () => {
    const reads: string[] = [];
    const sent = {
      kind: "Note" as const,
      get text() {
        reads.push("text");
        return "a";
      },
    };
    const program = keepLast();
    program.dispatch(sent);

    const [kept] = program.getState();
    expect(`${kept?.text}${kept?.text}`).toBe("aa");
    expect(reads).toEqual(["text"]);
    expect(kept).toEqual({ kind: "Note", text: "a" });
    expect(kept === sent).toBe(false);
  });

  it("is refused when it holds a function, before update sees it", () => {
    const withFunction = { kind: "Note" as const, text: "a", go: () => 1 };
    const program = keepLast();

    expect(() => program.dispatch(withFunction)).toThrow(REFUSAL);
    expect(() => relayDispatch(program.dispatch, (own: Note) => own)(withFunction)).toThrow(
      REFUSAL,
    );
    expect(program.getState()).toEqual([]);
  });

  it("is a copy of what a view sent through a relay as well", () => {
    const sent = { kind: "Note" as const, text: "a" };
    const program = keepLast();
    relayDispatch(program.dispatch, (own: Note) => own)(sent);

    const [kept] = program.getState();
    expect(kept).toEqual(sent);
    expect(kept === sent).toBe(false);
  });
});
