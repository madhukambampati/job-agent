import { PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { allTools, GROUPS } from "../src/catalog";
import { McpServer, PROTOCOL_VERSIONS } from "../src/server";

const server = new McpServer(allTools());

async function exchange(lines: string[]): Promise<Record<string, unknown>[]> {
  const input = new PassThrough();
  const out: string[] = [];
  const done = server.serve(input, (l) => out.push(l));
  for (const l of lines) input.write(l + "\n");
  input.end();
  await done;
  return out.join("").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

describe("protocol", () => {
  it("negotiates the protocol version", async () => {
    for (const v of PROTOCOL_VERSIONS) {
      const r = (await server.handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: v, capabilities: {}, clientInfo: { name: "t", version: "1" } } })) as { result: { protocolVersion: string; capabilities: object; serverInfo: { name: string } } };
      expect(r.result.protocolVersion).toBe(v);
      expect(r.result.capabilities).toEqual({ tools: { listChanged: false } });
    }
    const r = (await server.handle({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } })) as { result: { protocolVersion: string } };
    expect(r.result.protocolVersion).toBe(PROTOCOL_VERSIONS[0]);
  });

  it("answers requests and ignores notifications, over a stream", async () => {
    const res = await exchange([
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }),
      JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
      JSON.stringify({ jsonrpc: "2.0", id: "p", method: "ping" }),
      "{not json",
      JSON.stringify({ jsonrpc: "2.0", id: 3, method: "resources/list" }),
      JSON.stringify({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "no-such-tool", arguments: {} } }),
      JSON.stringify({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "base64", arguments: { input: "hi", mode: "encode" } } }),
    ]);
    const byId = new Map(res.map((r) => [JSON.stringify(r.id), r]));
    expect(res).toHaveLength(6);
    expect(byId.get('"p"')).toEqual({ jsonrpc: "2.0", id: "p", result: {} });
    expect((byId.get("null") as { error: { code: number } }).error.code).toBe(-32700);
    expect((byId.get("3") as { error: { code: number } }).error.code).toBe(-32601);
    expect((byId.get("4") as { error: { code: number } }).error.code).toBe(-32602);
    expect((byId.get("5") as { result: { content: { text: string }[] } }).result.content[0]!.text).toContain("aGk=");
  });

  it("returns tool mistakes as readable results, not protocol errors", async () => {
    const r = await server.callTool("base64", { nonsense: 1 });
    expect(r.isError).toBe(true);
    expect(r.content[0]!.text).toMatch(/Unknown argument: nonsense/);
    const bad = await server.callTool("json-formatter", { input: "{oops" });
    expect(bad.isError).toBe(true);
  });
});

describe("catalog", () => {
  const tools = allTools();
  it("has valid, unique names and object schemas", () => {
    const names = new Set<string>();
    for (const t of tools) {
      expect(t.name).toMatch(/^[a-z0-9-]{1,64}$/);
      expect(names.has(t.name)).toBe(false);
      names.add(t.name);
      expect(t.inputSchema.type).toBe("object");
      expect(t.description.length).toBeGreaterThan(20);
      for (const r of t.inputSchema.required ?? []) expect(t.inputSchema.properties).toHaveProperty(r);
      expect(GROUPS).toContain(t.group);
    }
    expect(tools.length).toBeGreaterThan(170);
  });
  it("filters by group", () => {
    expect(allTools(["pdf"]).every((t) => t.group === "pdf")).toBe(true);
    expect(allTools(["pdf", "image"]).length).toBe(allTools(["pdf"]).length + allTools(["image"]).length);
  });
});

describe("docs", () => {
  it("docs/platform/MCP_TOOLS.md matches the catalogue (regenerate with: bun scripts/tools-md.ts)", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { toolsMarkdown } = await import("../src/docs");
    expect(readFileSync(join(__dirname, "../../../docs/platform/MCP_TOOLS.md"), "utf8")).toBe(toolsMarkdown());
  });
});
