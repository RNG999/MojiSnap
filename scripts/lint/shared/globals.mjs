import { isBound, lookup } from "./scopes.mjs";

/** Path segment for a property that cannot be decided statically (`obj[key]`, `...rest`). */
export const UNKNOWN = "*";

const GLOBAL_OBJECTS = new Set(["globalThis", "window", "self", "frames", "parent", "top"]);
const GLOBAL_OBJECT_PROPS = new Set(["defaultView", "contentWindow"]);
export const WRAPPERS = new Set([
  "ParenthesizedExpression",
  "ChainExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
]);
export const TYPE_ONLY = new Set([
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
export function isBareCall({ path, role }) {
  const [, ...members] = path;
  return role === "call" && members.length === 0;
}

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

/** The binding an access path starts from (`holder` of `holder.a.b`), and the path from it. */
export function boundPath(node, scopes) {
  const expr = unwrapExpr(node);
  if (expr?.type === "Identifier") {
    const binding = lookup(expr.name, scopes);
    return binding && { binding, path: [expr.name] };
  }
  if (expr?.type !== "MemberExpression") {
    return undefined;
  }
  const base = boundPath(expr.object, scopes);
  return base && { binding: base.binding, path: [...base.path, keyName(expr) ?? UNKNOWN] };
}

/**
 * The binding a name was first taken from: `const h = holder; const n = h.inner;` makes both `h`
 * and `n` other names for `holder`. A call in between is not followed, so its result is its own.
 */
export function originOf(binding) {
  const source = binding.init && boundPath(binding.init, binding.scopes);
  return source && source.binding !== binding ? originOf(source.binding) : binding;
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

export function globalPath(node, scopes) {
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

export function destructuredPaths(pattern, base) {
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

export function bindingOf(node) {
  if (node.type === "VariableDeclarator" && node.init) {
    return [node.id, node.init];
  }
  if (node.type === "AssignmentExpression" || node.type === "AssignmentPattern") {
    return [node.left, node.right];
  }
  return undefined;
}
