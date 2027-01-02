/** Nodes that open a scope; what each declares is resolved by name from the innermost outwards. */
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

const ofKind = (kind) => (name) => ({ name, kind });

/** `declare` only tells the type checker about a global, so it must not hide one. */
function declaredBindings(statement) {
  const decl = statement?.declaration ?? statement;
  if (!decl || decl.declare) {
    return [];
  }
  if (decl.type === "VariableDeclaration") {
    return decl.declarations.flatMap((d) =>
      patternNames(d.id).map((name) => ({ name, kind: decl.kind, init: d.init })),
    );
  }
  if (decl.type === "FunctionDeclaration" || decl.type === "ClassDeclaration") {
    return patternNames(decl.id).map(ofKind("function"));
  }
  if (decl.type === "ImportDeclaration") {
    return decl.specifiers.map((s) => ({
      name: s.local.name,
      kind: "import",
      imported: s.imported?.name ?? s.imported?.value,
      source: decl.source.value,
    }));
  }
  return [];
}

/**
 * What a scope declares, by name. A binding knows its `kind` (const | let | var | function |
 * param | import), the scope `node` that holds it, the `scopes` it is resolved in, for a variable
 * the `init` it starts from, and for a parameter of a function the pattern that `declared` it.
 */
function scopeBindings(node) {
  const body = Array.isArray(node.body) ? node.body : [];
  const declared = [
    ...patternNames(node.id).map(ofKind("function")),
    ...(node.params ?? []).flatMap((param) =>
      patternNames(param).map((name) => ({ name, kind: "param", declared: param })),
    ),
    ...patternNames(node.param).map(ofKind("param")),
    ...[...body, node.init, node.left].flatMap(declaredBindings),
    ...(node.cases ?? []).flatMap((c) => c.consequent.flatMap(declaredBindings)),
  ];
  return new Map(declared.map((binding) => [binding.name, { ...binding, node }]));
}

/**
 * The declaration of `name` that is visible: of those reachable through parent scopes, the one
 * the fewest steps out (Néron, Tolmach, Visser & Wachsmuth, A Theory of Name Resolution, ESOP
 * 2015, section 2.3, rule V2).
 */
export function lookup(name, scopes) {
  return scopes.find((bindings) => bindings.has(name))?.get(name);
}

export function isBound(name, scopes) {
  return lookup(name, scopes) !== undefined;
}

/** The scopes seen from inside `node`: its own in front when it opens one, each binding knowing them. */
export function enterScope(node, outer) {
  if (!SCOPES.has(node.type)) {
    return outer;
  }
  const scopes = [scopeBindings(node), ...outer];
  scopes[0].forEach((binding) => Object.assign(binding, { scopes }));
  return scopes;
}

/** Whether the module itself declares `name` at its top: an import of it does not count. */
export function declaresAtTop(program, name) {
  const binding = scopeBindings(program).get(name);
  return binding !== undefined && binding.kind !== "import";
}

/** The modules that declare `name` themselves: an import of it means one of these. */
export function modulesDeclaring(parsedFiles, name) {
  return parsedFiles.filter(({ program }) => declaresAtTop(program, name));
}

export function isModuleLevel(binding) {
  return binding.node.type === "Program";
}
