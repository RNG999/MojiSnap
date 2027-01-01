import { describe, expect, it } from "vitest";
import { parseNdlYaml } from "./ndl";

describe("parseNdlYaml", () => {
  it("parses mapping, block list, and inline list formats while ignoring comments and outer sections", () => {
    const mapYaml = [
      "# header comment",
      "0: ignored_before_names",
      "names:",
      "  # comment inside names",
      '  0: "line_main"',
      "  1: 'line_title'",
      "nc: 2",
      "  2: ignored_after_names",
    ].join("\r\n");

    const mapResult = parseNdlYaml(mapYaml);
    expect(mapResult.size).toBe(2);
    expect(mapResult.get(0)).toBe("line_main");
    expect(mapResult.get(1)).toBe("line_title");
    expect(mapResult.has(2)).toBe(false);

    const listYaml = "names:\r\n  - line_main\r\n  - 'line_title'\r\nother: true\r\n";
    const listResult = parseNdlYaml(listYaml);
    expect(listResult.get(0)).toBe("line_main");
    expect(listResult.get(1)).toBe("line_title");

    const inlineYaml = "names: ['line_main', , \"line_note\"]\r\n";
    const inlineResult = parseNdlYaml(inlineYaml);
    expect(inlineResult.get(0)).toBe("line_main");
    expect(inlineResult.has(1)).toBe(false);
    expect(inlineResult.get(2)).toBe("line_note");
  });
});
