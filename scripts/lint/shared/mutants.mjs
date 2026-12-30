import { parseSync, visitorKeys } from "oxc-parser";
import { walkAst } from "./ast.mjs";

const NEVER = JSON.stringify("\0never");
/** "." or "||" is syntax; only text with a letter or digit can name something to tolerate. */
const HAS_WORD_RE = /[\p{L}\p{N}]/u;
/** Text with spaces or parentheses is a message for people, not a name a rule matches on. */
const PROSE_RE = /[\s()]/u;
/** Node types and their field names describe syntax, not the code a rule tolerates. */
const AST_VOCABULARY = new Set([...Object.keys(visitorKeys), ...Object.values(visitorKeys).flat()]);
const SIZE_PROPERTIES = new Set(["length", "size"]);
const LOOPS = new Set(["ForStatement", "WhileStatement", "DoWhileStatement"]);

/** `{ kind, message }` names a violation; whether it is tolerated is decided in the .toml. */
export function violationKind(node) {
  if (node.type !== "ObjectExpression") {
    return undefined;
  }
  const named = (name) => node.properties.find((p) => p.key?.name === name);
  return named("message") && named("kind");
}

function isLengthAccess(node) {
  return node.type === "MemberExpression" && SIZE_PROPERTIES.has(node.property.name);
}

/** Positions whose value is structure rather than a judgement about the linted code. */
function structuralNodes(program) {
  const nodes = new Set();
  walkAst(program, (node) => {
    const kind = violationKind(node);
    if (kind) {
      walkAst(kind, (inner) => nodes.add(inner));
    }
    if (node.type === "CallExpression") {
      // `readdir(dir, { withFileTypes: true })` names an option, not something to tolerate.
      const options = node.arguments.filter((argument) => argument.type === "ObjectExpression");
      options.flatMap((o) => o.properties).forEach((property) => nodes.add(property.key));
    }
    if (node.type === "ImportDeclaration") {
      nodes.add(node.source);
    } else if (LOOPS.has(node.type)) {
      for (const part of [node.init, node.test, node.update]) {
        walkAst(part, (inner) => nodes.add(inner));
      }
    } else if (node.type === "MemberExpression" && node.computed) {
      nodes.add(node.property);
    } else if (node.type === "BinaryExpression" && isLengthAccess(node.left)) {
      nodes.add(node.right);
    } else if (node.type === "BinaryExpression" && node.left.operator === "typeof") {
      nodes.add(node.right);
    }
  });
  return nodes;
}

function replacementsFor(node) {
  if (node.type === "TemplateLiteral") {
    return node.expressions.length === 0 ? [NEVER] : [];
  }
  if (node.type !== "Literal") {
    return [];
  }
  if (node.regex) {
    return ["/(?!)/u"];
  }
  if (typeof node.value === "number") {
    return ["-1e9", "1e9"];
  }
  const isName =
    typeof node.value === "string" && HAS_WORD_RE.test(node.value) && !PROSE_RE.test(node.value);
  return isName && !AST_VOCABULARY.has(node.value) ? [NEVER] : [];
}

/** Every way to make one value in a rule script match nothing. AST node names are exempt. */
export function listMutants(rel, code) {
  const { program } = parseSync(rel, code, { sourceType: "module" });
  const structural = structuralNodes(program);
  const mutants = [];
  const add = (node, text) =>
    mutants.push({
      code: code.slice(0, node.start) + text + code.slice(node.end),
      line: code.slice(0, node.start).split("\n").length,
      source: code.slice(node.start, node.end),
      label: typeof node.value === "string" ? node.value : code.slice(node.start, node.end),
    });
  walkAst(program, (node) => {
    // `{ clip: true }[name]` is a list in disguise; `{ name: compute() }` is just a record.
    const isLookupEntry =
      node.type === "Property" && node.key.type === "Identifier" && node.value.type === "Literal";
    if (isLookupEntry && !structural.has(node.key)) {
      add(node.key, NEVER);
    }
    if (!structural.has(node)) {
      replacementsFor(node).forEach((text) => add(node, text));
    }
  });
  return mutants;
}

function countViolations(run) {
  return run().filter((message) => !message.includes("stale exception")).length;
}

/** One definition for both checks: a value is an allowance iff removing it adds violations. */
export function findUnneededAllowances(allowances, run, withoutAllowance) {
  const baseline = countViolations(run);
  return allowances.filter(
    (allowance) => withoutAllowance(allowance, () => countViolations(run)) <= baseline,
  );
}

/** A mutant that throws (e.g. a broken config key) proves nothing, so it is counted, not judged. */
async function countMutant(mutant, loadMutant) {
  try {
    return countViolations(await loadMutant(mutant));
  } catch {
    return undefined;
  }
}

export async function findHiddenAllowances(mutants, run, loadMutant) {
  const baseline = countViolations(run);
  const hidden = [];
  const crashed = [];
  for (const mutant of mutants) {
    const count = await countMutant(mutant, loadMutant);
    if (count === undefined) {
      crashed.push(mutant);
    } else if (count > baseline) {
      hidden.push(mutant);
    }
  }
  return { hidden, crashed };
}
