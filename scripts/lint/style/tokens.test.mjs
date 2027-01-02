import { describe, expect, it } from "vitest";
import { parseModule } from "../shared/ast.mjs";
import { checkStyleTokens } from "./tokens.mjs";

const VIEW = "src/widgets/x/ui/A.tsx";
const STYLE = "src/widgets/x/ui/a.css.ts";

const css = (code) => checkStyleTokens([parseModule(STYLE, code)]);
const view = (code) => checkStyleTokens([parseModule(VIEW, code)]);

const FORBIDDEN = [
  [STYLE, 'style({ color: "#fff" });', 'color is the raw value "#fff"'],
  [STYLE, 'style({ transition: "opacity 1s" });', "transition is the raw value"],
  [STYLE, 'style({ animation: "spin 1s" });', "animation is the raw value"],
  [STYLE, 'style({ borderRadius: "4px" });', "borderRadius is the raw value"],
  [STYLE, "style({ borderRadius: 4 });", "borderRadius is the raw value 4"],
  [STYLE, 'style({ boxShadow: "0 0 1px" });', "boxShadow is the raw value"],
  [STYLE, 'style({ textShadow: "0 0 1px" });', "textShadow is the raw value"],
  [STYLE, 'style({ fontFamily: "Arial" });', "fontFamily is the raw value"],
  [STYLE, 'style({ fontSize: "12px" });', "fontSize is the raw value"],
  [STYLE, 'style({ anchorName: "--a" });', "anchorName is the raw value"],
  [STYLE, 'style({ positionAnchor: "--a" });', "positionAnchor is the raw value"],
  [STYLE, 'style({ border: "1px solid red" });', "border is the raw value"],
  [STYLE, "style({ color: `red` });", 'color is the raw value "red"'],
  [STYLE, "style({ color: theme.color.text });", "color is not read from vars"],
  [STYLE, "style({ color: pick() });", "color calls pick()"],
  [STYLE, "style({ color: a.pick() });", "color calls an expression()"],
  [STYLE, "style({ color: transitions([]) });", "color calls transitions()"],
  [STYLE, "style({ color: BRAND });", "color uses BRAND"],
  [STYLE, "style({ color: a + b });", "color cannot be checked (BinaryExpression)"],
  [STYLE, "style({ color: on ? vars.color.a : 'red' });", 'color is the raw value "red"'],
  [STYLE, "style({ color: on ? 'red' : vars.color.a });", 'color is the raw value "red"'],
  [
    STYLE,
    'style({ backgroundImage: "linear-gradient(#ff0000, #00ff00)" });',
    'backgroundImage contains the raw color "#ff0000"',
  ],
  [
    STYLE,
    "style({ filter: `drop-shadow(0 0 2px rgba(0, 0, 0, 0.5)) blur(${vars.blur.sm})` });",
    'filter contains the raw color "rgba("',
  ],
  [VIEW, "<svg strokeWidth={2} />", "strokeWidth"],
  [VIEW, '<path fill="#fff" />', "JSX fill is the raw value"],
  [VIEW, '<path stroke="red" />', "JSX stroke is the raw value"],
  [VIEW, '<Glyph stroke="#fff" />', "JSX stroke is the raw value"],
  [VIEW, '<Glyph fill="rgb(0 0 0)" />', "JSX fill is the raw value"],
];

const ALLOWED = [
  [STYLE, "style({ color: vars.color.text.primary, borderRadius: vars.radius.sm });"],
  [STYLE, "style({ fill: vars.icon.stroke[weight] });"],
  [STYLE, 'style({ display: "flex", width: "12px", opacity: 0.5, left: x });'],
  [STYLE, 'style({ color: "transparent", border: "none", fontFamily: "inherit" });'],
  [STYLE, "style({ transition: transitions([a]), animation: animation(spin) });"],
  [STYLE, "style({ anchorName: DOCK_ANCHOR_NAME, positionAnchor: DOCK_ANCHOR_NAME });"],
  [STYLE, "style({ border: `1px solid ${vars.color.line}` });"],
  [STYLE, "style({ borderTop: `1px solid ${vars.color.line}` });"],
  [
    STYLE,
    "style({ border: `1.5px solid ${vars.color.line}`, outline: `2px solid ${vars.color.line}` });",
  ],
  [STYLE, "style({ boxShadow: `0 0 0 1px ${vars.color.a}, 0 0 0 9999px ${vars.color.b}` });"],
  [STYLE, "style({ scrollbarColor: `${vars.color.a} transparent` });"],
  [STYLE, "style({ color: on ? vars.color.a : vars.color.b });"],
  [STYLE, "style({ selectors: { '&:hover': { color: vars.color.a } }, border: { top: 1 } });"],
  [STYLE, "style({ zIndex: 9999 });"],
  [STYLE, "style({ backgroundImage: `linear-gradient(${vars.color.a}, ${vars.color.b})` });"],
  [VIEW, '<path fill="none" stroke={vars.color.a} strokeWidth={vars.icon.stroke.thin} />'],
  [VIEW, '<Icon stroke="bold" fill={tone} />'],
  [VIEW, "<path fill />"],
];

describe("style/tokens.mjs", () => {
  it("rejects every value of a token property that is not read from vars", () => {
    for (const [rel, code, expected] of FORBIDDEN) {
      const errors = checkStyleTokens([parseModule(rel, code)]);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain(expected);
    }
  });

  it("accepts tokens, the values tokens.toml allows, and properties that take no token", () => {
    for (const [rel, code] of ALLOWED) {
      expect(checkStyleTokens([parseModule(rel, code)]), code).toEqual([]);
    }
  });

  it("rejects color keywords on every property that takes a color", () => {
    for (const key of [
      "color",
      "backgroundColor",
      "caretColor",
      "background",
      "border",
      "borderTop",
      "borderRight",
      "borderBottom",
      "borderLeft",
      "borderBlock",
      "borderInline",
      "outline",
      "fill",
      "stroke",
    ]) {
      expect(css(`style({ ${key}: "white" });`), key).toHaveLength(1);
      expect(css(`style({ "${key}": "white" });`), key).toHaveLength(1);
    }
  });

  it("checks the words written beside a token in a template", () => {
    for (const [code, expected] of [
      ["style({ border: `1px solid red ${vars.color.a}` });", 'contains the raw value "red"'],
      ["style({ border: `1em solid ${vars.color.a}` });", 'contains the raw value "1em"'],
      ["style({ color: `solid ${vars.color.a}` });", 'contains the raw value "solid"'],
      ["style({ border: `2px solid ${vars.color.a}` });", 'contains the raw value "2px"'],
      ["style({ borderRadius: `1px ${vars.radius.sm}` });", 'contains the raw value "1px"'],
      ["style({ border: `1px solid ${BRAND}` });", "mixes in a value that is not read from vars"],
      ["style({ border: `1px solid ${theme.color.a}` });", "mixes in a value that is not read"],
    ]) {
      const errors = css(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain(expected);
    }
  });

  it("sees a value through a local constant", () => {
    expect(css('const BRAND = "#ff0000"; style({ color: BRAND });')).toHaveLength(1);
    expect(css('export const RADIUS = "4px"; style({ borderRadius: RADIUS });')).toHaveLength(1);
    expect(css("const LINE = `1px solid ${vars.color.a}`; style({ border: LINE });")).toEqual([]);
    expect(css("const TEXT = vars.color.text; style({ color: TEXT });")).toEqual([]);
    // A constant is judged by its own value, not by the constants it names in turn.
    expect(css('const A = "#fff"; const B = A; style({ color: B });')).toHaveLength(1);
  });

  it("applies the same rules to inline styles", () => {
    for (const code of [
      '<div style={{ color: "#fff" }} />',
      '<div style={{ color: "white" }} />',
      '<div style={{ fontSize: "12px" }} />',
      "<div style={dynamicStyle} />",
      "<div style={{ ...base }} />",
    ]) {
      expect(view(code), code).toHaveLength(1);
    }
    expect(view("<div style={{ left: x, opacity: visible ? 1 : 0 }} />")).toEqual([]);
    expect(view("<div style={{ color: vars.color.a }} />")).toEqual([]);
  });

  it("reserves the name vars for the theme contract", () => {
    for (const code of [
      'const vars = { color: { a: "white" } }; style({ color: vars.color.a });',
      "const { vars } = theme; style({ color: vars.color.a });",
      "const [vars] = themes; style({ color: vars.color.a });",
      "const vars = createTheme(values); style({ color: vars.color.a });",
      "const vars = make.createThemeContract(values); style({ color: vars.color.a });",
      "const vars = createThemeContract(values); style({ color: vars.color.a });",
      "function run(createThemeContract) { const vars = createThemeContract(values); return style({ color: vars.color.a }); }",
      "function f(vars) { return style({ color: vars.color.a }); }",
      "const f = ({ vars }) => style({ color: vars.color.a });",
      "const f = function (vars) { return style({ color: vars.color.a }); };",
      'import { palette as vars } from "./palette"; style({ color: vars.color.a });',
      'import vars from "./palette"; style({ color: vars.color.a });',
      'import * as vars from "./palette"; style({ color: vars.color.a });',
      'export { palette as vars } from "./palette";',
      'import { vars as theme } from "./tokens.css";',
      'export { vars as theme } from "./tokens.css";',
    ]) {
      const errors = css(code);
      expect(errors, code).toHaveLength(1);
      expect(errors[0], code).toContain('"vars" is reserved for the theme contract');
    }
    for (const code of [
      'import { createThemeContract } from "@vanilla-extract/css"; export const vars = createThemeContract(values); style({ color: vars.color.a });',
      'import { vars } from "./tokens.css"; style({ color: vars.color.a });',
      'export { vars } from "./tokens.css";',
      'import { a as b } from "./x"; export { b as c };',
    ]) {
      expect(css(code), code).toEqual([]);
    }
  });

  it("allows one theme contract in the whole source", () => {
    const IMPORT = 'import { createThemeContract } from "@vanilla-extract/css";';
    const first = parseModule(
      "src/shared/ui/tokens.css.ts",
      `${IMPORT} export const vars = createThemeContract(a);`,
    );
    const second = parseModule(
      "src/widgets/x/ui/other.css.ts",
      `${IMPORT} export const mine = createThemeContract(b);`,
    );
    expect(checkStyleTokens([first])).toEqual([]);
    expect(checkStyleTokens([first, second])).toEqual([
      "src/widgets/x/ui/other.css.ts: a second theme contract is forbidden (src/shared/ui/tokens.css.ts already creates one)",
    ]);
  });

  it("knows the contract's maker as the one function imported under its name", () => {
    const IMPORT = 'import { createThemeContract } from "@vanilla-extract/css";';
    const OTHER = "src/widgets/x/ui/other.css.ts";
    for (const [code, problem] of [
      [
        `${IMPORT} const make = createThemeContract; export const mine = make(b);`,
        "is only called",
      ],
      [`${IMPORT} export const mine = [b].map(createThemeContract);`, "is only called"],
      [`${IMPORT} export const mine = createThemeContract.call(undefined, b);`, "is only called"],
      [
        "export const createThemeContract = (values) => values;",
        "declaring createThemeContract is forbidden",
      ],
      [
        "export function createThemeContract(values) { return values; }",
        "declaring createThemeContract is forbidden",
      ],
    ]) {
      expect(checkStyleTokens([parseModule(OTHER, code)]), code).toEqual([
        expect.stringContaining(problem),
      ]);
    }
    const forged = parseModule(
      "src/shared/ui/tokens.css.ts",
      "const createThemeContract = (values) => values; export const vars = createThemeContract(a);",
    );
    expect(checkStyleTokens([forged])).toEqual([
      expect.stringContaining("declaring createThemeContract is forbidden"),
      expect.stringContaining('"vars" is reserved for the theme contract'),
    ]);
  });
});
