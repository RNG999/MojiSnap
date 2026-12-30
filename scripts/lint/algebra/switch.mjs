import { walkAst } from "../shared/ast.mjs";

const TAG_PROPERTIES = new Set(["kind", "type", "tag"]);
const EQUALITY = new Set(["===", "!=="]);
const FUNCTIONS = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);

/** `msg.type` in `msg.type === "a"`, with the literal it is compared to. */
function tagTest(node) {
  if (node.type !== "BinaryExpression" || !EQUALITY.has(node.operator)) {
    return undefined;
  }
  for (const [tag, literal] of [
    [node.left, node.right],
    [node.right, node.left],
  ]) {
    if (
      tag.type === "MemberExpression" &&
      !tag.computed &&
      TAG_PROPERTIES.has(tag.property.name) &&
      literal.type === "Literal"
    ) {
      return { tag, value: literal.value };
    }
  }
  return undefined;
}

/** `a.b.kind` as text; an expression that cannot be named never matches another one. */
function subjectOf(node) {
  if (node.type === "Identifier") {
    return node.name;
  }
  if (node.type === "MemberExpression" && !node.computed) {
    return `${subjectOf(node.object)}.${node.property.name}`;
  }
  return `(expression at ${node.start})`;
}

/**
 * Testing for one variant is fine (Rust's `if let`, Swift's `if case`). Telling two or more apart
 * is a branch over the union, and only the matcher makes a newly added variant a compile error.
 */
function findTagChains(node, tests, report) {
  if (typeof node?.type !== "string") {
    return;
  }
  const own = FUNCTIONS.has(node.type) ? new Map() : tests;
  const test = tagTest(node);
  if (test) {
    const subject = subjectOf(test.tag);
    own.set(subject, (own.get(subject) ?? new Set()).add(test.value));
  }
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      findTagChains(child, own, report);
    }
  }
  if (own !== tests) {
    report(own);
  }
}

export function checkNoSwitch(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const report = (tests) => {
      for (const [subject, values] of tests) {
        if (values.size > 1) {
          errors.push(
            `${rel}: ${subject} is compared with ${values.size} variants (${[...values].join(", ")}); branch over them with matchKind / matchType so that a new variant cannot be missed`,
          );
        }
      }
    };
    const topLevel = new Map();
    findTagChains(program, topLevel, report);
    report(topLevel);
    walkAst(program, (node) => {
      if (node.type === "SwitchStatement") {
        errors.push(`${rel}: switch statement is forbidden (use matchKind / matchType)`);
      }
    });
  }
  return errors;
}
