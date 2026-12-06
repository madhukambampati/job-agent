/**
 * Talks to the real server process with the official MCP TypeScript SDK client over stdio, the way
 * an agent does. Needs Bun to run the TypeScript sources; skipped (reported as skipped) without it.
 */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const bun = [process.env.BUN, join(homedir(), ".bun/bin/bun"), "/usr/local/bin/bun"].find((p): p is string => !!p && existsSync(p));

describe.skipIf(!bun)("official MCP SDK client", () => {
  let client: Client;
  beforeAll(async () => {
    client = new Client({ name: "sdk-test", version: "1.0.0" });
    await client.connect(new StdioClientTransport({ command: bun!, args: [join(__dirname, "../src/main.ts")], stderr: "ignore" }));
  }, 30_000);
  afterAll(async () => { await client?.close(); });

  it("initialises and lists every tool with a valid schema", async () => {
    expect(client.getServerVersion()?.name).toBe("toolkit");
    expect(client.getServerCapabilities()?.tools).toBeTruthy();
    const { tools } = await client.listTools();
    expect(tools.length).toBeGreaterThan(170);
    expect(tools.find((t) => t.name === "pdf-merge")?.inputSchema.required).toEqual(["files"]);
  });

  it("calls tools and gets results and readable errors", async () => {
    const r = await client.callTool({ name: "url-encoder", arguments: { input: "a b&c" } });
    expect(r.isError).toBeFalsy();
    expect((r.content as { text: string }[])[0]!.text).toContain("a%20b%26c");
    const bad = await client.callTool({ name: "calculator", arguments: { expression: "1/(" } });
    expect(bad.isError).toBe(true);
    await client.ping();
  });

  it("can be limited to some groups", async () => {
    const c = new Client({ name: "sdk-test-2", version: "1.0.0" });
    await c.connect(new StdioClientTransport({ command: bun!, args: [join(__dirname, "../src/main.ts"), "--groups", "pdf"], stderr: "ignore" }));
    const { tools } = await c.listTools();
    expect(tools.every((t) => t.name.startsWith("pdf-") || t.name.endsWith("-to-pdf"))).toBe(true);
    await c.close();
  }, 30_000);
});
