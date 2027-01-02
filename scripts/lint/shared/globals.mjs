/** Path segment for a property that cannot be decided statically (`obj[key]`, `...rest`). */
export const UNKNOWN = "*";

const GLOBAL_OBJECTS = new Set(["globalThis", "window", "self", "frames", "parent", "top"]);
const GLOBAL_OBJECT_PROPS = new Set(["defaultView", "contentWindow"]);
const WRAPPERS = new Set([
  "ParenthesizedExpression",
  "ChainExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
]);
const TYPE_ONLY = new Set([
  "TSTypeAnnotation",
  "TSTypeParameterDeclaration",
  "TSTypeParameterInstantiation",
  "TSInterfaceDeclaration",
  "TSTypeAliasDeclaration",
  "TSDeclareFunction",
  "TSClassImplements",
  "ImportDeclaration",
  "ExportSpecifier",
  "MetaProperty",
]);
const SCOPES = new Set([
  "Program",
  "BlockStatement",
  "StaticBlock",
  "ForStatement",
  "ForInStatement",
  "ForOfStatement",
  "SwitchStatement",
  "CatchClause",
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "ClassDeclaration",
  "ClassExpression",
]);

export function isBareCall({ path, role }) {
  const [, ...members] = path;
  return role === "call" && members.length === 0;
}

const usesByProgram = new WeakMap();

export function unwrapExpr(node) {
  let cur = node;
  while (cur) {
    if (WRAPPERS.has(cur.type)) {
      cur = cur.expression;
    } else if (cur.type === "SequenceExpression") {
      cur = cur.expressions[cur.expressions.length - 1];
    } else {
      break;
    }
  }
  return cur;
}

export function staticString(node) {
  const expr = unwrapExpr(node);
  if (expr?.type === "Literal" && typeof expr.value === "string") {
    return expr.value;
  }
  if (expr?.type === "TemplateLiteral" && expr.expressions.length === 0) {
    return expr.quasis[0].value.cooked;
  }
  return undefined;
}

export function keyName(node) {
  const key = node.type === "MemberExpression" ? node.property : node.key;
  if (!node.computed && key.type === "Identifier") {
    return key.name;
  }
  return staticString(key);
}

function patternNames(node) {
  switch (node?.type) {
    case "Identifier":
      return [node.name];
    case "ObjectPattern":
      return node.properties.flatMap((p) => patternNames(p.value ?? p.argument));
    case "ArrayPattern":
      return node.elements.flatMap(patternNames);
    case "AssignmentPattern":
      return patternNames(node.left);
    case "RestElement":
      return patternNames(node.argument);
    case "TSParameterProperty":
      return patternNames(node.parameter);
    default:
      return [];
  }
}

/** `declare` only tells the type checker about a global, so it must not hide one. */
function declaredNames(statement) {
  const decl = statement?.declaration ?? statement;
  if (!decl || decl.declare) {
    return [];
  }
  if (decl.type === "VariableDeclaration") {
    return decl.declarations.flatMap((d) => patternNames(d.id));
  }
  if (decl.type === "FunctionDeclaration" || decl.type === "ClassDeclaration") {
    return patternNames(decl.id);
  }
  if (decl.type === "ImportDeclaration") {
    return decl.specifiers.map((s) => s.local.name);
  }
  return [];
}

function scopeNames(node) {
  const body = Array.isArray(node.body) ? node.body : [];
  return new Set([
    ...patternNames(node.id),
    ...(node.params ?? []).flatMap(patternNames),
    ...patternNames(node.param),
    ...[...body, node.init, node.left].flatMap(declaredNames),
    ...(node.cases ?? []).flatMap((c) => c.consequent.flatMap(declaredNames)),
  ]);
}

function isBound(name, scopes) {
  return scopes.some((names) => names.has(name));
}

function normalizePath(path) {
  let start = 0;
  while (GLOBAL_OBJECTS.has(path[start])) {
    start += 1;
  }
  return path[start] === "document" && path[start + 1] === "location"
    ? path.slice(start + 1)
    : path.slice(start);
}

function globalPath(node, scopes) {
  const expr = unwrapExpr(node);
  if (expr?.type === "Identifier") {
    return isBound(expr.name, scopes) ? undefined : normalizePath([expr.name]);
  }
  if (expr?.type !== "MemberExpression") {
    return undefined;
  }
  const name = keyName(expr) ?? UNKNOWN;
  if (GLOBAL_OBJECT_PROPS.has(name)) {
    return [];
  }
  const base = globalPath(expr.object, scopes);
  return base && normalizePath([...base, name]);
}

function destructuredPaths(pattern, base) {
  if (pattern.type === "AssignmentPattern") {
    return destructuredPaths(pattern.left, base);
  }
  if (pattern.type !== "ObjectPattern") {
    return [base];
  }
  return pattern.properties.flatMap((p) =>
    p.type === "Property"
      ? destructuredPaths(p.value, normalizePath([...base, keyName(p) ?? UNKNOWN]))
      : [[...base, UNKNOWN]],
  );
}

function bindingOf(node) {
  if (node.type === "VariableDeclarator" && node.init) {
    return [node.id, node.init];
  }
  if (node.type === "AssignmentExpression" || node.type === "AssignmentPattern") {
    return [node.left, node.right];
  }
  return undefined;
}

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
 * Every use of an unbound global, as its longest static access path: `window.chrome!["tabs"].query()`
 * is `["chrome", "tabs", "query"]` with role "call". The global object itself is `[]`.
 * Roles: call | assign | typeof | instanceof | value ("value" means the reference escapes, e.g. an
 * alias).
 * `node` is the enclosing call expression for a call, else the reference.
 */
export function collectGlobalUses(program) {
  const cached = usesByProgram.get(program) ?? findGlobalUses(program);
  usesByProgram.set(program, cached);
  return cached;
}

function findGlobalUses(program) {
  const uses = [];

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

  function visitChildren(node, scopes, skip) {
    for (const [key, value] of Object.entries(node)) {
      if (key === skip || value === null || typeof value !== "object") {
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
      uses.push({ path, role: "value", node });
    }
    visitOffPath(source, scopes);
    visit(pattern, node, "left", scopes);
    return true;
  }

  function visit(node, parent, key, outer) {
    if (typeof node?.type !== "string" || TYPE_ONLY.has(node.type) || node.declare === true) {
      return;
    }
    if (isPropertyNameSlot(parent, key) || key === "typeAnnotation") {
      return;
    }
    const scopes = SCOPES.has(node.type) ? [scopeNames(node), ...outer] : outer;
    if (visitBinding(node, scopes)) {
      return;
    }
    const path =
      WRAPPERS.has(node.type) ||
      /^(?:Identifier|MemberExpression|SequenceExpression)$/u.test(node.type)
        ? globalPath(node, scopes)
        : undefined;
    if (!path) {
      visitChildren(node, scopes);
      return;
    }
    const role = roleOf(parent, key);
    uses.push({ path, role, node: role === "call" ? parent : node });
    visitOffPath(node, scopes);
  }

  visit(program, undefined, undefined, []);
  return uses;
}
