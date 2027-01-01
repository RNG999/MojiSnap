import { FUNCTION_NODES, walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";
import {
  buildTypeGraph,
  declaredParams,
  findTypeDefinition,
  inferredNames,
  mappedKeys,
  walkScoped,
} from "../shared/typegraph.mjs";

const FUNCTION_TYPES = new Set(["TSFunctionType", "TSMethodSignature", "TSConstructorType"]);
const EFFECT_DEF_NAME_RE = /(?:Op|Cmd|Msg|Outcomes|Signature)$/u;
const SIGNATURE_CONSTRAINTS = new Set(["SignatureOf", "LawfulSignature"]);
const GENERIC_DECLARATIONS = new Set([
  "TSTypeAliasDeclaration",
  "TSInterfaceDeclaration",
  "FunctionDeclaration",
  "TSDeclareFunction",
]);
const INSTANTIATING_CALLS = new Set(["CallExpression", "NewExpression"]);

const allowedUtilityTypes = loadAllow(import.meta.url);

/** Judges one type: no function types, and every type it names is defined in src or allowed. */
function checkType(ctx, fileRel, typeNode, typeParams, trace) {
  const follow = (refName) => {
    if (allowedUtilityTypes.has(refName) || typeParams.has(refName)) {
      return;
    }
    const definition = findTypeDefinition(ctx.graph, fileRel, refName);
    if (!definition) {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively references disallowed ambient/external type "${refName}" via ${trace}`,
      );
      return;
    }
    const visitKey = `${definition.fileRel}::${refName}`;
    if (ctx.visited.has(visitKey)) {
      return;
    }
    ctx.visited.add(visitKey);
    checkTypeBody(ctx, definition.fileRel, definition.node, `${trace} -> ${refName}`);
  };

  walkAst(typeNode, (inner) => {
    if (FUNCTION_TYPES.has(inner.type)) {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively contains function type via ${trace} (capability escape / higher-order effect forbidden)`,
      );
      return;
    }
    if (inner.type === "TSInterfaceHeritage" && inner.expression?.type === "Identifier") {
      follow(inner.expression.name);
      return;
    }
    if (inner.type !== "TSTypeReference") {
      return;
    }
    if (inner.typeName?.type === "TSQualifiedName") {
      ctx.errors.push(
        `${ctx.originRel}: effect signature "${ctx.rootName}" transitively references qualified ambient type via ${trace}`,
      );
      return;
    }
    if (inner.typeName?.type !== "Identifier") {
      return;
    }
    follow(inner.typeName.name);
  });
}

function checkTypeBody(ctx, fileRel, declNode, trace) {
  const typeParams = new Set([
    ...declaredParams(declNode),
    ...mappedKeys(declNode),
    ...inferredNames(declNode),
  ]);
  const parts =
    declNode.type === "TSTypeAliasDeclaration"
      ? [declNode.typeAnnotation]
      : [...(declNode.extends ?? []), declNode.body];
  for (const part of parts) {
    checkType(ctx, fileRel, part, typeParams, trace);
  }
}

export function genericOf(node) {
  if (node.type === "VariableDeclarator" && FUNCTION_NODES.has(node.init?.type)) {
    return [node.id?.name, node.init];
  }
  return GENERIC_DECLARATIONS.has(node.type) ? [node.id?.name, node] : [];
}

function referencedName(typeNode) {
  return typeNode?.type === "TSTypeReference" && typeNode.typeName?.type === "Identifier"
    ? typeNode.typeName.name
    : undefined;
}

/**
 * Which type parameters of a generic stand for operations or their outcomes: a parameter
 * constrained as a signature (SignatureOf<P>, LawfulSignature<P>), that P, and
 * whatever constrains those or is constrained by them.
 */
export function effectParams(generic) {
  const params = generic?.typeParameters?.params ?? [];
  const named = (typeNode) => params.filter((p) => p.name?.name === referencedName(typeNode));
  const marked = new Set(
    params
      .filter((p) => SIGNATURE_CONSTRAINTS.has(referencedName(p.constraint)))
      .flatMap((p) => [p, ...named(p.constraint.typeArguments?.params[0])]),
  );
  for (const param of marked) {
    for (const bound of named(param.constraint)) {
      marked.add(bound);
    }
    for (const narrowed of params.filter((p) => named(p.constraint).includes(param))) {
      marked.add(narrowed);
    }
  }
  return marked;
}

function effectPositions(parsedFiles) {
  const positions = new Map();
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      const [name, generic] = genericOf(node);
      const marked = effectParams(generic);
      if (name !== undefined && marked.size > 0) {
        const indexes = generic.typeParameters.params.flatMap((p, index) =>
          marked.has(p) ? [index] : [],
        );
        positions.set(name, new Set([...(positions.get(name) ?? []), ...indexes]));
      }
    });
  }
  return positions;
}

function instantiated(node) {
  if (node.type === "TSTypeReference") {
    return referencedName(node);
  }
  return INSTANTIATING_CALLS.has(node.type) && node.callee?.type === "Identifier"
    ? node.callee.name
    : undefined;
}

/** A type given where a generic expects operations or outcomes is a signature whatever its name. */
function checkInstantiations(graph, positions, { rel, program }, errors) {
  walkScoped(program, new Set(), (node, scope) => {
    const name = instantiated(node);
    const marked = positions.get(name);
    const args = node.typeArguments?.params;
    if (!marked || !args) {
      return;
    }
    for (const index of marked) {
      const arg = args[index];
      if (arg === undefined) {
        continue;
      }
      const rootName = referencedName(arg) ?? `type argument of ${name}`;
      const ctx = { graph, originRel: rel, rootName, visited: new Set(), errors };
      checkType(
        ctx,
        rel,
        arg,
        new Set([...scope, ...mappedKeys(arg), ...inferredNames(arg)]),
        `${name}<…>`,
      );
    }
  });
}

export function checkEffectSignatures(parsedFiles) {
  const errors = [];
  const graph = buildTypeGraph(parsedFiles);
  const positions = effectPositions(parsedFiles);

  for (const { rel, program } of parsedFiles) {
    walkAst(program, (node) => {
      if (
        (node.type === "TSTypeAliasDeclaration" || node.type === "TSInterfaceDeclaration") &&
        node.id?.type === "Identifier" &&
        EFFECT_DEF_NAME_RE.test(node.id.name) &&
        !node.typeParameters?.params?.length
      ) {
        const ctx = {
          graph,
          originRel: rel,
          rootName: node.id.name,
          visited: new Set([`${rel}::${node.id.name}`]),
          errors,
        };
        checkTypeBody(ctx, rel, node, node.id.name);
      }
    });
  }
  for (const file of parsedFiles) {
    checkInstantiations(graph, positions, file, errors);
  }
  return [...new Set(errors)];
}
