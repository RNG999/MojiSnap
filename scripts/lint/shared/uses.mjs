import {
  TYPE_ONLY,
  UNKNOWN,
  WRAPPERS,
  bindingOf,
  boundPath,
  destructuredPaths,
  globalPath,
} from "./globals.mjs";
import { enterScope } from "./scopes.mjs";

const usesByProgram = new WeakMap();

/** The fields of a node that declare names and are not uses of them. */
const DECLARING = {
  VariableDeclarator: ["id"],
  FunctionDeclaration: ["id", "params"],
  FunctionExpression: ["id", "params"],
  ArrowFunctionExpression: ["params"],
  ClassDeclaration: ["id"],
  ClassExpression: ["id"],
  CatchClause: ["param"],
};

function roleOf(parent, key) {
  if (parent?.type === "CallExpression" && key === "callee") {
    return "call";
  }
  if (parent?.type === "AssignmentExpression" && key === "left") {
    return "assign";
  }
  if (parent?.type === "BinaryExpression" && parent.operator === "instanceof" && key === "right") {
    return "instanceof";
  }
  return parent?.type === "UnaryExpression" && parent.operator === "typeof" ? "typeof" : "value";
}

function isPropertyNameSlot(parent, key) {
  const named =
    key === "key" || (parent?.type === "MemberExpression" && key === "property") || key === "label";
  return named && !parent.computed;
}

/**
 * Every use of a declared name, as collectGlobalUses gives them for globals, with the `binding`
 * it resolves to in its scope. `written` marks the target of an assignment or of `++` / `--`.
 * The name in a declaration is not a use of it.
 */
export function collectBindingUses(program) {
  return collectUses(program).bound;
}

/**
 * Every use of an unbound global, as its longest static access path: `window.chrome!["tabs"].query()`
 * is `["chrome", "tabs", "query"]` with role "call". The global object itself is `[]`.
 * Roles: call | assign | typeof | instanceof | value ("value" means the reference escapes, e.g. an
 * alias).
 * `node` is the enclosing call expression for a call, else the reference. `renamed` marks a global
 * that a declaration or an assignment gives another name.
 */
export function collectGlobalUses(program) {
  return collectUses(program).globals;
}

function collectUses(program) {
  const cached = usesByProgram.get(program) ?? findUses(program);
  usesByProgram.set(program, cached);
  return cached;
}

/** `const parse = JSON.parse`: the global gets a name of the module's own. */
function isRenamed(parent, key) {
  return (
    (parent?.type === "VariableDeclarator" && key === "init") ||
    (parent?.type === "AssignmentExpression" && key === "right")
  );
}

function isWritten(parent, key) {
  return (
    (parent?.type === "AssignmentExpression" && key === "left") ||
    parent?.type === "UpdateExpression"
  );
}

function findUses(program) {
  const uses = [];
  const bound = [];

  /** What an access path steps over still runs: computed keys and the earlier operands of `(a, b)`. */
  function visitOffPath(node, scopes) {
    let cur = node;
    while (cur) {
      if (WRAPPERS.has(cur.type)) {
        cur = cur.expression;
      } else if (cur.type === "SequenceExpression") {
        const [last, ...earlier] = cur.expressions.toReversed();
        earlier.toReversed().forEach((operand) => visit(operand, cur, "expressions", scopes));
        cur = last;
      } else if (cur.type === "MemberExpression") {
        if (cur.computed) {
          visit(cur.property, cur, "property", scopes);
        }
        cur = cur.object;
      } else {
        return;
      }
    }
  }

  /** A pattern declares its names; only its defaults and computed keys are uses. */
  function visitDeclared(pattern, parent, scopes) {
    switch (pattern?.type) {
      case "Identifier":
        return;
      case "ObjectPattern":
        pattern.properties.forEach((property) => {
          if (property.computed) {
            visit(property.key, property, undefined, scopes);
          }
          visitDeclared(property.value ?? property.argument, property, scopes);
        });
        return;
      case "ArrayPattern":
        pattern.elements.forEach((element) => visitDeclared(element, pattern, scopes));
        return;
      case "AssignmentPattern":
        visitDeclared(pattern.left, pattern, scopes);
        visit(pattern.right, pattern, "right", scopes);
        return;
      case "RestElement":
        visitDeclared(pattern.argument, pattern, scopes);
        return;
      case "TSParameterProperty":
        visitDeclared(pattern.parameter, pattern, scopes);
        return;
      default:
        visit(pattern, parent, undefined, scopes);
    }
  }

  function visitChildren(node, scopes) {
    const declared = DECLARING[node.type] ?? [];
    for (const [key, value] of Object.entries(node)) {
      if (value === null || typeof value !== "object") {
        continue;
      }
      if (declared.includes(key)) {
        [value].flat().forEach((pattern) => visitDeclared(pattern, node, scopes));
        continue;
      }
      for (const child of Array.isArray(value) ? value : [value]) {
        visit(child, node, key, scopes);
      }
    }
  }

  function visitBinding(node, scopes) {
    const [pattern, source] = bindingOf(node) ?? [];
    const base = pattern?.type === "ObjectPattern" ? globalPath(source, scopes) : undefined;
    if (!base) {
      return false;
    }
    for (const path of destructuredPaths(pattern, base)) {
      uses.push({ path, role: "value", renamed: true, node });
    }
    visitOffPath(source, scopes);
    if (node.type === "VariableDeclarator") {
      visitDeclared(pattern, node, scopes);
    } else {
      visit(pattern, node, "left", scopes);
    }
    return true;
  }

  function visit(node, parent, key, outer) {
    if (typeof node?.type !== "string" || TYPE_ONLY.has(node.type) || node.declare === true) {
      return;
    }
    if (isPropertyNameSlot(parent, key) || key === "typeAnnotation") {
      return;
    }
    const scopes = enterScope(node, outer);
    if (visitBinding(node, scopes)) {
      return;
    }
    const isAccess =
      WRAPPERS.has(node.type) ||
      /^(?:Identifier|MemberExpression|SequenceExpression)$/u.test(node.type);
    const path = isAccess ? globalPath(node, scopes) : undefined;
    const role = roleOf(parent, key);
    const site = role === "call" ? parent : node;
    if (path) {
      uses.push({ path, role, renamed: isRenamed(parent, key), node: site });
      visitOffPath(node, scopes);
      return;
    }
    const local = isAccess ? boundPath(node, scopes) : undefined;
    if (local) {
      bound.push({ ...local, role, written: isWritten(parent, key), node: site });
      visitOffPath(node, scopes);
      return;
    }
    visitChildren(node, scopes);
  }

  visit(program, undefined, undefined, []);
  return { globals: uses, bound };
}

function matches(path, known) {
  return path.every(
    (segment, at) => at >= known.length || segment === known[at] || segment === UNKNOWN,
  );
}

const ASKS_ONLY = new Set(["typeof", "instanceof"]);

/** Called, handed on as a value, reached through `.call` or a computed key, or handed on whole. */
function reaching(uses, known) {
  return uses.filter(
    ({ path, role }) =>
      matches(path, known) &&
      !ASKS_ONLY.has(role) &&
      (path.length >= known.length || role === "value"),
  );
}

/** Every use that reaches a global function the rules know by its name, such as `JSON.parse`. */
export function usesOfGlobal(program, known) {
  return reaching(
    collectGlobalUses(program).filter(({ path }) => path[0] === known[0]),
    known,
  );
}

/** The same for a function imported under its own name, such as `Effect.gen`. */
export function usesOfImport(program, known) {
  return reaching(
    collectBindingUses(program).filter(
      ({ binding }) => binding.kind === "import" && binding.imported === known[0],
    ),
    known,
  );
}

/** Those that are not plain calls of it: a rule that checks its calls checks nothing of these. */
export function otherThanCalls(uses, known) {
  return uses.filter(
    ({ path, role }) =>
      !(role === "call" && path.length === known.length && !path.includes(UNKNOWN)),
  );
}

/**
 * A function the rules know by its name: the `calls` of the one imported under that name, and
 * its `others`, the uses a rule that checks calls would not see. A local function of the same
 * name is neither.
 */
export function callsOfImport(program, name) {
  const uses = usesOfImport(program, [name]);
  const others = otherThanCalls(uses, [name]);
  return {
    calls: new Set(uses.filter((use) => !others.includes(use)).map((use) => use.node)),
    others,
  };
}
