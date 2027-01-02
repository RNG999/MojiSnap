import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkResumedOnce } from "./resume.mjs";

const MODEL = "src/entities/x/model/a.ts";
const errorsOf = (code) => checkResumedOnce([parseModule(MODEL, code)]);
const clause = (text) => `handle(program, pure, { Inc: ${text} });`;

describe("effect/resume.mjs", () => {
  it("allows a clause that does not resume or resumes once", () => {
    for (const text of [
      "() => pure(0)",
      "(op) => pure(op.n)",
      "({ reason }) => pure(err(reason))",
      "(_op, resume) => pure(0)",
      "(op, resume) => resume(op.n)",
      "function (op, resume) { return resume(op.n); }",
      "(op, resume) => bind(wire(op), (outcome) => resume(outcome))",
      "(op, resume) => bind(a, (x) => bind(b, (y) => resume(x + y)))",
    ]) {
      expect(errorsOf(clause(text)), text).toEqual([]);
    }
  });

  it("reports a clause that names resume more than once", () => {
    const errors = errorsOf(
      clause("(_op, again) => bind(again(true), (l) => bind(again(false), (r) => pure(l + r)))"),
    );
    expect(errors).toEqual([
      `${MODEL}: the clause of handle for "Inc" names again 2 times (a clause resumes at most once)`,
    ]);
    expect(errorsOf(clause("(_op, k) => choose(k(1), k(2), k(3))"))[0]).toContain(
      "names k 3 times",
    );
  });

  it("reports a resume that is handed on", () => {
    for (const text of [
      "(op, resume) => bind(wire(op), resume)",
      "(op, resume) => later(resume)",
      "(op, resume) => resume",
      "(op, resume) => resume.call(undefined, 1)",
      "(op, resume) => [resume][0](1)",
    ]) {
      expect(errorsOf(clause(text)), text).toEqual([
        `${MODEL}: the clause of handle for "Inc" resume is handed on instead of being called (a clause resumes at most once)`,
      ]);
    }
  });

  it("reports a resume called in a loop, of every kind of loop", () => {
    for (const loop of [
      "for (let i = 0; i < n; i = i + 1) { out.push(resume(i)); }",
      "for (const key in keys) { out.push(resume(key)); }",
      "for (const item of items) { out.push(resume(item)); }",
      "while (more()) { out.push(resume(1)); }",
      "do { out.push(resume(1)); } while (more());",
    ]) {
      expect(errorsOf(clause(`(op, resume) => { ${loop} return all(out); }`)), loop).toEqual([
        `${MODEL}: the clause of handle for "Inc" resume is called in a loop (a clause resumes at most once)`,
      ]);
    }
  });

  it("reports a resume called in a function other than the continuation of a bind", () => {
    for (const text of [
      "(op, resume) => all(items.map((item) => resume(item)))",
      "(op, resume) => all(items.map(function (item) { return resume(item); }))",
      "(op, resume) => bind((x) => resume(x), next)",
      "(op, resume) => bind(a, (x) => all(items.map((item) => resume(item))))",
      "(op, resume) => { function each(item) { return resume(item); } return all(items.map(each)); }",
    ]) {
      expect(errorsOf(clause(text)), text).toEqual([
        `${MODEL}: the clause of handle for "Inc" resume is called in a function that is not the continuation of a bind (a clause resumes at most once)`,
      ]);
    }
  });

  it("allows a resumed program as a branch of a conditional, where it goes straight on", () => {
    for (const text of [
      "(op, resume) => (op.n > 0 ? resume(op.n) : pure(0))",
      "(op, resume) => bind(op.n > 0 ? resume(op.n) : pure(0), (rest) => pure(rest + 1))",
      "(op, resume) => { return op.n > 0 ? pure(0) : resume(op.n); }",
      "(op, resume) => bind(ask, (x) => (x > 0 ? resume(x) : pure(0)))",
    ]) {
      expect(errorsOf(clause(text)), text).toEqual([]);
    }
  });

  it("reports a resumed program that is kept or handed on", () => {
    for (const text of [
      "(op, resume) => { const rest = resume(op.n); return bind(rest, () => rest); }",
      "(op, resume) => twice(resume(op.n))",
      "(op, resume) => bind(ask, resume(op.n))",
      "(op, resume) => [resume(op.n)]",
      "(op, resume) => (resume(op.n) ? pure(0) : pure(1))",
      "(op, resume) => twice(op.n > 0 ? resume(op.n) : pure(0))",
      "(op, resume) => { let rest; rest = resume(op.n); return rest; }",
    ]) {
      expect(errorsOf(clause(text)), text).toEqual([
        `${MODEL}: the clause of handle for "Inc" resume gives a program that is kept or handed on, and so may be run twice (a clause resumes at most once)`,
      ]);
    }
  });

  it("reports a clause that is not written where it can be read", () => {
    for (const text of ["clauseFor(1)", "other", "cond ? a : b", "forwarded()"]) {
      expect(errorsOf(clause(text)), text).toEqual([
        `${MODEL}: the clause of handle for "Inc" must be an inline function (a clause resumes at most once)`,
      ]);
    }
  });

  it("reports a resume that is not a plain second parameter", () => {
    for (const text of [
      "(op, { again }) => again(1)",
      "(op, ...rest) => rest[0](1)",
      "(op, resume, extra) => resume(1)",
    ]) {
      expect(errorsOf(clause(text)), text).toEqual([
        `${MODEL}: the clause of handle for "Inc" must take resume as a plain second parameter, and no more (a clause resumes at most once)`,
      ]);
    }
  });

  it("reads the clauses only as an inline object without a spread, and names a quoted kind", () => {
    expect(errorsOf("handle(program, pure, clauses);")).toEqual([
      `${MODEL}: the clauses of handle must be written inline as an object (a table made elsewhere cannot be checked)`,
    ]);
    expect(errorsOf("handle(program, pure);")).toHaveLength(1);
    expect(errorsOf("handle(program, pure, { ...base, Inc: () => pure(0) });")).toEqual([
      `${MODEL}: the clauses of handle must be listed one by one, without a spread`,
    ]);
    expect(
      errorsOf('handle(program, pure, { "ocr:progress": (op, k) => twice(k, k), Inc: other });'),
    ).toEqual([
      `${MODEL}: the clause of handle for "ocr:progress" names k 2 times (a clause resumes at most once)`,
      `${MODEL}: the clause of handle for "Inc" must be an inline function (a clause resumes at most once)`,
    ]);
  });

  it("looks only at calls of handle", () => {
    expect(errorsOf("other(program, pure, { Inc: (op, k) => twice(k, k) });")).toEqual([]);
    expect(errorsOf("x.handle(program, pure, { Inc: (op, k) => twice(k, k) });")).toEqual([]);
  });
});
