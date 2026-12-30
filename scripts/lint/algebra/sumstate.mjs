import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";

const flagTolerantTypes = loadAllow(import.meta.url);
const IS_FLAG_RE = /^is[A-Z]/u;

function extractStringUnionLiterals(typeNode, localAliases) {
  if (!typeNode || typeof typeNode !== "object") {
    return undefined;
  }
  if (typeNode.type === "TSTypeReference" && typeNode.typeName?.type === "Identifier") {
    return localAliases.get(typeNode.typeName.name);
  }
  if (typeNode.type !== "TSUnionType" || typeNode.types.length < 2) {
    return undefined;
  }
  const values = [];
  for (const member of typeNode.types) {
    if (
      member.type === "TSLiteralType" &&
      member.literal?.type === "Literal" &&
      typeof member.literal.value === "string"
    ) {
      values.push(member.literal.value);
    } else {
      return undefined;
    }
  }
  return values;
}

function collectLocalStringUnions(program) {
  const aliases = new Map();
  walkAst(program, (node) => {
    if (node.type === "TSTypeAliasDeclaration" && node.id?.type === "Identifier") {
      const literals = extractStringUnionLiterals(node.typeAnnotation, aliases);
      if (literals) {
        aliases.set(node.id.name, literals);
      }
    }
  });
  return aliases;
}

function collectObjectProperties(members) {
  const props = [];
  for (const member of members) {
    if (member.type === "TSPropertySignature" && member.key?.type === "Identifier") {
      props.push({
        name: member.key.name,
        typeNode: member.typeAnnotation?.typeAnnotation,
      });
    }
  }
  return props;
}

function checkProductMembers(rel, typeName, members, localAliases, errors) {
  const props = collectObjectProperties(members);
  const propNames = new Set(props.map((p) => p.name));

  for (const prop of props) {
    const literals = extractStringUnionLiterals(prop.typeNode, localAliases);
    if (!literals) {
      continue;
    }
    const overlap = literals.filter((lit) => lit !== prop.name && propNames.has(lit));
    if (overlap.length > 0) {
      errors.push(
        `${rel}: ${typeName} mixes tag "${prop.name}" with sibling payload (${overlap.join(", ")}) in a product; use a discriminated sum type`,
      );
    }
  }

  if (!flagTolerantTypes.has(typeName)) {
    const isBoolFlags = props
      .filter((p) => IS_FLAG_RE.test(p.name) && p.typeNode?.type === "TSBooleanKeyword")
      .map((p) => p.name);
    if (isBoolFlags.length >= 2) {
      errors.push(
        `${rel}: ${typeName} defines multiple boolean state flags (${isBoolFlags.join(", ")}); model exclusive states as a discriminated sum type`,
      );
    }
  }
}

export function checkSumStateModeling(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const localAliases = collectLocalStringUnions(program);
    walkAst(program, (node) => {
      if (node.type === "TSInterfaceDeclaration" && node.id?.type === "Identifier") {
        checkProductMembers(rel, node.id.name, node.body?.body ?? [], localAliases, errors);
      } else if (
        node.type === "TSTypeAliasDeclaration" &&
        node.id?.type === "Identifier" &&
        node.typeAnnotation?.type === "TSTypeLiteral"
      ) {
        checkProductMembers(
          rel,
          node.id.name,
          node.typeAnnotation.members ?? [],
          localAliases,
          errors,
        );
      }
    });
  }
  return errors;
}
