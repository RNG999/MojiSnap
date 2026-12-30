/**
 * Stands in for vitest when meta/values.mjs replays the lint tests against a mutated rule:
 * it only collects the tests, so one process can run them once per mutant.
 */
import { expect } from "vitest";

const collected = [];

export function takeTests() {
  return collected.splice(0);
}

export function describe(_name, body) {
  body();
}

export function it(name, body) {
  collected.push({ name, body });
}

export { expect, it as test };
