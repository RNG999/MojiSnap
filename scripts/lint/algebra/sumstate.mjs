import { walkAst } from "../shared/ast.mjs";
import { loadAllow } from "../shared/config.mjs";

const independentFlagTypes = loadAllow(import.meta.url);
const EFFECT_TYPE = "Effect";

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

/** The second type argument of Effect maps each operation to its outcome: a table, not a state. */
function collectOutcomeTables(parsedFiles) {
  const tables = new Set();
  for (const { program } of parsedFiles) {
    walkAst(program, (node) => {
      const [, outcomes] = node.typeArguments?.params ?? [];
      if (
        node.type === "TSTypeReference" &&
        node.typeName?.type === "Identifier" &&
        node.typeName.name === EFFECT_TYPE &&
        outcomes?.type === "TSTypeReference" &&
        outcomes.typeName?.type === "Identifier"
      ) {
        tables.add(outcomes.typeName.name);
      }
    });
  }
  return tables;
}

function checkProductMembers({ rel, typeName, members, localAliases, outcomeTables }, errors) {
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

  const flags = props.filter((p) => p.typeNode?.type === "TSBooleanKeyword").map((p) => p.name);
  if (flags.length >= 2 && !outcomeTables.has(typeName) && !independentFlagTypes.has(typeName)) {
    errors.push(
      `${rel}: ${typeName} has several boolean fields (${flags.join(", ")}); model exclusive states as a discriminated sum type, or list the type in algebra/sumstate.toml if every combination is valid`,
    );
  }
}

/**
 * No source read gives a mechanical test that tells exclusive state flags from independent
 * booleans, so every type with two or more boolean fields is reported until the .toml lists it.
 */
export function checkSumStateModeling(parsedFiles) {
  const errors = [];
  const outcomeTables = collectOutcomeTables(parsedFiles);
  for (const { rel, program } of parsedFiles) {
    const localAliases = collectLocalStringUnions(program);
    const check = (typeName, members) =>
      checkProductMembers({ rel, typeName, members, localAliases, outcomeTables }, errors);
    walkAst(program, (node) => {
      if (node.type === "TSInterfaceDeclaration" && node.id?.type === "Identifier") {
        check(node.id.name, node.body?.body ?? []);
      } else if (node.type === "TSTypeAliasDeclaration" && node.id?.type === "Identifier") {
        walkAst(node.typeAnnotation, (inner) => {
          if (inner.type === "TSTypeLiteral") {
            check(node.id.name, inner.members ?? []);
          }
        });
      }
    });
  }
  return errors;
}
