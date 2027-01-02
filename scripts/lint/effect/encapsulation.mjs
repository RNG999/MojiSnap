import { walkAst } from "../shared/ast.mjs";
import { createExceptionFilter } from "../shared/config.mjs";

const reportWithExceptions = createExceptionFilter(import.meta.url);
const FREER_TAGS = new Set(["pure", "impure"]);
const OP_CALL_INSIDES = new Set(["unpack", "continuedBy"]);

function isFreerTagProperty(node) {
  return (
    node.type === "Property" &&
    node.key?.type === "Identifier" &&
    node.key.name === "tag" &&
    node.value?.type === "Literal" &&
    typeof node.value.value === "string" &&
    FREER_TAGS.has(node.value.value)
  );
}

function isOpCallUnpack(node) {
  return (
    node.type === "MemberExpression" &&
    !node.computed &&
    node.property?.type === "Identifier" &&
    OP_CALL_INSIDES.has(node.property.name)
  );
}

export function checkFreerEncapsulation(parsedFiles) {
  const errors = [];
  for (const { rel, program } of parsedFiles) {
    const fileErrors = [];
    walkAst(program, (node) => {
      if (isFreerTagProperty(node)) {
        fileErrors.push({
          kind: "tag",
          message: `${rel}: raw Freer tag "${node.value.value}" construction is forbidden (use pure / perform / bind)`,
        });
      } else if (isOpCallUnpack(node)) {
        fileErrors.push({
          kind: `.${node.property.name}`,
          message: `${rel}: taking an operation call apart with ".${node.property.name}" is forbidden (run the program with interpret)`,
        });
      }
    });
    reportWithExceptions(rel, fileErrors, errors);
  }
  return errors;
}
