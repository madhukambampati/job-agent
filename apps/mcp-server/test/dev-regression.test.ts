import { expect, test } from "vitest";
import { devTools } from "../src/dev";

test("direction-aware samples remain plain text in the MCP schema", () => {
  const tools = devTools();
  for (const id of ["base64", "text-to-hex", "query-string-converter", "env-to-json", "char-code-converter"]) {
    const description = tools.find((t) => t.name === id)!.inputSchema.properties.input!.description;
    expect(description).toContain("Example:");
    expect(description).not.toContain("=>");
  }
});

test("MCP data tools share spreadsheet-safe output", async () => {
  const tool = devTools().find((t) => t.name === "csv-columns")!;
  const result = await tool.call({ input: "name,amount\n=1+1,-12.5\n" });
  expect(JSON.stringify(result)).toContain("'=1+1");
});
