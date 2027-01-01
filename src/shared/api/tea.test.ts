import { describe, expect, it, vi } from "vitest";
import {
  flatMap,
  just,
  noCmd,
  nothing,
  perform,
  pure,
  withCmds,
  type Effect,
  type Maybe,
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

  it("runs a command as a program on handlers that read the environment, and dispatches its outcome", async () => {
    type Op = { readonly kind: "Read" } | { readonly kind: "Log"; readonly line: string };
    type Answers = { readonly Read: number; readonly Log: undefined };
    const toProgram = (cmd: Cmd): Effect<Op, Answers, Maybe<Msg>> =>
      flatMap(perform<Op, Answers, { readonly kind: "Read" }>({ kind: "Read" }), (n) =>
        flatMap(
          perform<Op, Answers, Extract<Op, { readonly kind: "Log" }>>({
            kind: "Log",
            line: `${cmd.kind} read ${n}`,
          }),
          () => pure(n > 0 ? just<Msg>({ kind: "Done" }) : nothing()),
        ),
      );
    const logged: string[] = [];
    const env = { source: 7, lines: logged };
    const handlers = {
      Read: (_op: Op, { source }: { readonly source: number }) => Promise.resolve(source),
      Log: (op: Extract<Op, { readonly kind: "Log" }>, { lines }: { readonly lines: string[] }) => {
        lines.push(op.line);
        return Promise.resolve(undefined);
      },
    };

    const program = startProgram<number, Msg, Cmd>({
      init: withCmds(0, [{ kind: "FollowUp" }]),
      update: (model, msg) => noCmd(msg.kind === "Done" ? model + 10 : model),
      run: runCmdPrograms(toProgram, handlers, env),
    });

    await vi.waitFor(() => expect(program.getState()).toBe(10));
    expect(env.lines).toEqual(["FollowUp read 7"]);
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

  it("is refused when it holds a function, before update or send sees it", () => {
    const withFunction = { kind: "Note" as const, text: "a", go: () => 1 };
    const program = keepLast();
    const send = vi.fn((own: Note): Note => own);

    expect(() => program.dispatch(withFunction)).toThrow(REFUSAL);
    expect(() => relayDispatch(program.dispatch, send)(withFunction)).toThrow(REFUSAL);
    expect(send).not.toHaveBeenCalled();
    expect(program.getState()).toEqual([]);
  });

  it("reaches send as a copy too", () => {
    const sent = { kind: "Note" as const, text: "a" };
    const program = keepLast();
    const send = vi.fn((own: Note): Note => ({ kind: "Note", text: `${own.text}!` }));
    relayDispatch(program.dispatch, send)(sent);

    expect(send.mock.calls[0]?.[0]).toEqual(sent);
    expect(send.mock.calls[0]?.[0]).not.toBe(sent);
    expect(program.getState()).toEqual([{ kind: "Note", text: "a!" }]);
  });
});
