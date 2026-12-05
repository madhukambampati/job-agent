import { describe, expect, it } from "vitest";
import { availableTools, searchTools, validateRegistry, type ToolEntry } from "../src/index";

const tool = (over: Partial<ToolEntry>): ToolEntry => ({
  id: "x",
  name: "X",
  description: "d",
  category: "everyday",
  route: "/x",
  keywords: [],
  formats: { input: [], output: [] },
  processing: "",
  browserRequirements: [],
  privacy: "local-only",
  offline: true,
  status: "available",
  dependencies: [],
  knownLimitations: [],
  ...over,
});

const tools = [
  tool({ id: "regex-tester", name: "Regex Tester", route: "/regex-tester", keywords: ["regular expression", "pattern"], description: "Test patterns" }),
  tool({ id: "markdown-editor", name: "Markdown Editor", route: "/markdown-editor", keywords: ["md", "notes"], description: "Write markdown with a preview" }),
  tool({ id: "planned-thing", name: "Video Editor", route: "/video-editor", status: "planned" }),
];

describe("tool registry", () => {
  it("lists only available tools", () => {
    expect(availableTools(tools).map((t) => t.id)).toEqual(["regex-tester", "markdown-editor"]);
  });

  it("ranks name matches above keyword and description matches", () => {
    expect(searchTools(tools, "markdown")[0].id).toBe("markdown-editor");
    expect(searchTools(tools, "pattern").map((t) => t.id)).toEqual(["regex-tester"]);
  });

  it("requires every query word to match", () => {
    expect(searchTools(tools, "regex markdown")).toEqual([]);
  });

  it("ignores case and accents", () => {
    expect(searchTools(tools, "RÉGEX")[0].id).toBe("regex-tester");
  });

  it("returns everything for an empty query", () => {
    expect(searchTools(tools, "  ")).toHaveLength(3);
  });

  it("validates ids, routes and duplicates", () => {
    expect(validateRegistry(tools)).toEqual([]);
    const bad = validateRegistry([tool({ id: "Bad Id", route: "no-slash" }), tool({ id: "a", route: "/a" }), tool({ id: "a", route: "/a" })]);
    expect(bad).toContain("Bad Id: id must be kebab-case");
    expect(bad).toContain("Bad Id: route must be a lowercase path");
    expect(bad).toContain("a: duplicate id");
    expect(bad).toContain("a: duplicate route /a");
  });
});
