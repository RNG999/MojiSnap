import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";
import { HANDLER_SEGMENTS } from "../shared/files.mjs";
import { keyName, staticString, unwrapExpr } from "../shared/globals.mjs";
import { buildTypeGraph, findTypeDefinition } from "../shared/typegraph.mjs";

const CALLS = new Set(["CallExpression", "NewExpression", "TaggedTemplateExpression"]);
const COMPARISONS = new Set(["==", "===", "!=", "!=="]);
const FUNCTION_TYPES = new Set([
  "TSFunctionType",
  "TSConstructorType",
  "TSMethodSignature",
  "TSCallSignatureDeclaration",
  "TSConstructSignatureDeclaration",
]);
const LOOSELY_CHECKED = new Set(["TSMethodSignature", "ClassDeclaration", "ClassExpression"]);
const UNIVERSAL_MEMBER = "constructor";
/** Members of the standard library that hand back `any`, whatever they were given. */
const UNTYPED_MEMBERS = new Map([
  [
    "Object",
    new Set([
      "assign",
      "create",
      "defineProperties",
      "defineProperty",
      "getOwnPropertyDescriptor",
      "getOwnPropertyDescriptors",
      "getPrototypeOf",
      "setPrototypeOf",
    ]),
  ],
  ["Array", new Set(["isArray"])],
]);
/** Constructors whose result is typed with `any` when nothing says what they hold. */
const UNTYPED_WHEN_EMPTY = new Set(["Map", "WeakMap"]);
const UNTYPED_ALWAYS = "Array";
const TYPEOF_OF_A_FUNCTION = "function";
const FUNCTION_INTERFACE = "Function";
/** Constraints that no function meets, so a type parameter under one cannot stand for a function. */
const DATA_CONSTRAINTS = new Set([
  "TSStringKeyword",
  "TSNumberKeyword",
  "TSBooleanKeyword",
  "TSBigIntKeyword",
  "TSLiteralType",
]);

const reportWithExceptions = createExceptionFilter(import.meta.url);

function isHandlerLayer(rel) {
  return rel.split("/").some((part) => HANDLER_SEGMENTS.has(part));
}

function isTypeof(node) {
  const expr = unwrapExpr(node);
  return expr?.type === "UnaryExpression" && expr.operator === "typeof";
}

function asksWhetherFunction(node) {
  if (node.type === "BinaryExpression" && COMPARISONS.has(node.operator)) {
    return [
      [node.left, node.right],
      [node.right, node.left],
    ].some(([side, other]) => isTypeof(side) && staticString(other) === TYPEOF_OF_A_FUNCTION);
  }
  return (
    node.type === "SwitchStatement" &&
    isTypeof(node.discriminant) &&
    node.cases.some((clause) => staticString(clause.test) === TYPEOF_OF_A_FUNCTION)
  );
}

/** Whether the type, followed through the src types it names, has something callable in it. */
function namesCallable(graph, rel, typeNode, seen) {
  let found = false;
  walkAst(typeNode, (inner) => {
    if (FUNCTION_TYPES.has(inner.type)) {
      found = true;
    }
    const name =
      inner.type === "TSTypeReference" && inner.typeName?.type === "Identifier"
        ? inner.typeName.name
        : undefined;
    if (name === FUNCTION_INTERFACE) {
      found = true;
    }
    const definition = name === undefined ? undefined : findTypeDefinition(graph, rel, name);
    const key = `${definition?.fileRel}::${name}`;
    if (definition && !seen.has(key)) {
      seen.add(key);
      found ||= namesCallable(graph, definition.fileRel, definition.node, seen);
    }
  });
  return found;
}

function isDataConstraint(node) {
  return node?.type === "TSUnionType"
    ? node.types.every(isDataConstraint)
    : DATA_CONSTRAINTS.has(node?.type);
}

/** Names of the type parameters in the file that a function type could be put in place of. */
function openTypeParameters(program) {
  const names = new Set();
  walkAst(program, (node) => {
    if (node.type === "TSTypeParameter" && !isDataConstraint(node.constraint)) {
      names.add(node.name.name);
    }
  });
  return names;
}

function namesAnyOf(typeNode, names) {
  let found = false;
  walkAst(typeNode, (inner) => {
    found ||=
      inner.type === "TSTypeReference" &&
      inner.typeName?.type === "Identifier" &&
      names.has(inner.typeName.name);
  });
  return found;
}

function memberName(node) {
  if (node.type === "MemberExpression") {
    return keyName(node);
  }
  return node.type === "Property" && !node.shorthand ? keyName(node) : node.key?.name;
}

/** A way to a function that every value has, or that the standard library types as `any`. */
function reachesBehindTheType(node) {
  if (node.type !== "MemberExpression" && node.type !== "Property") {
    return undefined;
  }
  const name = memberName(node);
  if (name === UNIVERSAL_MEMBER) {
    return name;
  }
  const owner = node.type === "MemberExpression" ? node.object?.name : undefined;
  return UNTYPED_MEMBERS.get(owner)?.has(name) ? `${owner}.${name}` : undefined;
}

function buildsUntyped(node) {
  const name = CALLS.has(node.type) && !node.typeArguments ? node.callee?.name : undefined;
  if (name === UNTYPED_ALWAYS) {
    return true;
  }
  return (
    node.type === "NewExpression" && UNTYPED_WHEN_EMPTY.has(name) && node.arguments.length === 0
  );
}

function discoveries(graph, rel, node, open) {
  const behind = reachesBehindTheType(node);
  if (behind !== undefined) {
    return [
      {
        kind: behind,
        message: `${rel}: a pure layer must not use ${behind}; it reaches a function behind the type of what it was handed`,
      },
    ];
  }
  if (buildsUntyped(node)) {
    return [
      {
        kind: "untyped",
        message: `${rel}: a pure layer must not build ${node.callee.name} without saying what it holds; its contents would be typed as any, and any can be called (write ${node.callee.name}<…>)`,
      },
    ];
  }
  if (LOOSELY_CHECKED.has(node.type)) {
    return [
      {
        kind: "method",
        message: `${rel}: a pure layer must not declare a method signature or a class; TypeScript compares their parameters loosely, so data could be passed where a function is expected (write the member as a property with a function type)`,
      },
    ];
  }
  if (asksWhetherFunction(node)) {
    return [
      {
        kind: "typeof",
        message: `${rel}: a pure layer must not ask whether a value is a function (typeof … "function"); it would let it call what it was handed as data`,
      },
    ];
  }
  if (
    node.type === "TSTypePredicate" &&
    namesCallable(graph, rel, node.typeAnnotation, new Set())
  ) {
    return [
      {
        kind: "predicate",
        message: `${rel}: a pure layer must not declare a type predicate for a callable type; it would let it call what it was handed as data`,
      },
    ];
  }
  if (node.type === "TSTypePredicate" && namesAnyOf(node.typeAnnotation, open)) {
    return [
      {
        kind: "genericPredicate",
        message: `${rel}: a pure layer must not declare a type predicate for a type parameter that a function type could stand for; inferred from an argument, it would let it call what it was handed as data (give the parameter a constraint such as "extends string")`,
      },
    ];
  }
  if (
    CALLS.has(node.type) &&
    node.typeArguments &&
    namesCallable(graph, rel, node.typeArguments, new Set())
  ) {
    return [
      {
        kind: "typeArgument",
        message: `${rel}: a pure layer must not give a callable type as a type argument of a call; a generic type predicate would turn data into something it can call`,
      },
    ];
  }
  return [];
}

/**
 * A pure layer is handed data, and a value typed as data cannot be called. The ways to make it
 * callable without a cast are asking at run time whether it is a function, a type predicate that
 * says so, and a generic one told so by a type argument or by an argument. With none of them, a function hidden in
 * a field the type does not declare stays out of reach.
 */
export function checkCallableDiscovery(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    if (isHandlerLayer(rel)) {
      continue;
    }
    const found = [];
    const open = openTypeParameters(program);
    walkAst(program, (node) => {
      found.push(...discoveries(graph, rel, node, open));
    });
    reportWithExceptions(rel, found, errors);
  }
  return [...new Set(errors)];
}
