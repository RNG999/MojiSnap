import { describe, expect, it } from "vitest";
import { parseNdlYaml } from "./ndl";

describe("parseNdlYaml", () => {
  it("parses mapping and inline list formats in ndl.yaml", () => {
    const mapYaml = "names:\n  0: line_main\n  1: 'line_title'\nother: 123\n";
    expect(parseNdlYaml(mapYaml).get(0)).toBe("line_main");
    expect(parseNdlYaml(mapYaml).get(1)).toBe("line_title");

    const inlineYaml = "names: [line_main, line_note]\n";
    expect(parseNdlYaml(inlineYaml).get(1)).toBe("line_note");
  });
});
