import { describe, expect, it } from "vitest";
import { subscribeStorageChanges } from "./subscription";

type Listener = Parameters<typeof subscribeStorageChanges>[2];

function createStorageChanges() {
  const listeners = new Set<Listener>();
  return {
    listeners,
    addListener: (listener: Listener) => {
      listeners.add(listener);
    },
    removeListener: (listener: Listener) => {
      listeners.delete(listener);
    },
  };
}

const listener: Listener = () => {};

const refuse = (): never => {
  throw new Error("Extension context invalidated.");
};

describe("subscribeStorageChanges", () => {
  it("adds the listener, and the returned function removes it", () => {
    const storageChanges = createStorageChanges();
    const unsubscribe = subscribeStorageChanges({ id: "x" }, storageChanges, listener);
    expect([...storageChanges.listeners]).toEqual([listener]);

    unsubscribe();
    expect(storageChanges.listeners.size).toBe(0);
  });

  it("does not subscribe once the extension is gone", () => {
    const storageChanges = createStorageChanges();
    const gone = {
      get id(): string {
        return refuse();
      },
    };

    subscribeStorageChanges(gone, storageChanges, () => {})();
    subscribeStorageChanges({ id: "" }, storageChanges, () => {})();

    expect(storageChanges.listeners.size).toBe(0);
  });

  it("swallows a failure to add or to remove", () => {
    const failsToAdd = { addListener: refuse, removeListener: refuse };
    const failsToRemove = { ...createStorageChanges(), removeListener: refuse };

    expect(() => subscribeStorageChanges({ id: "x" }, failsToAdd, () => {})()).not.toThrow();
    expect(() => subscribeStorageChanges({ id: "x" }, failsToRemove, () => {})()).not.toThrow();
  });
});
