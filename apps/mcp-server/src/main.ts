#!/usr/bin/env bun
/**
 * toolkit-mcp: the platform's local tools for AI agents.
 *
 *   toolkit-mcp                       serve MCP over stdio (what agents run)
 *   toolkit-mcp --groups pdf,image    serve only some groups
 *   toolkit-mcp list                  list the tools
 *   toolkit-mcp call <tool> '<json>'  run one tool from a shell, print the result
 */
import { allTools, GROUPS } from "./catalog";
import { McpServer, SERVER_VERSION } from "./server";

const HELP = `toolkit-mcp ${SERVER_VERSION}: local text, data, developer, PDF and image tools for AI agents, over MCP (stdio).
Nothing is sent anywhere: the tools run on this computer.

Usage:
  toolkit-mcp [--groups a,b]          Serve MCP over stdin/stdout (point your agent at this).
  toolkit-mcp list [--groups a,b]     List the tools.
  toolkit-mcp call <tool> [json]      Run one tool and print its result (json: its arguments).
  toolkit-mcp --version | --help

Groups: ${GROUPS.join(", ")}

Example agent configuration (Claude Code):
  claude mcp add toolkit -- /path/to/toolkit-mcp
`;

async function main(argv: string[]) {
  let groups: string[] | null = null;
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--groups" || a === "-g") groups = (argv[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a.startsWith("--groups=")) groups = a.slice(9).split(",").map((s) => s.trim()).filter(Boolean);
    else rest.push(a);
  }
  if (rest[0] === "--help" || rest[0] === "-h" || rest[0] === "help") { process.stdout.write(HELP); return 0; }
  if (rest[0] === "--version" || rest[0] === "-v") { process.stdout.write(`${SERVER_VERSION}\n`); return 0; }
  if (groups) {
    const bad = groups.filter((g) => !GROUPS.includes(g));
    if (bad.length) { process.stderr.write(`Unknown group${bad.length > 1 ? "s" : ""}: ${bad.join(", ")}. Groups: ${GROUPS.join(", ")}\n`); return 2; }
  }
  const tools = allTools(groups);
  const server = new McpServer(tools, (s) => process.stderr.write(`[toolkit-mcp] ${s}\n`));

  if (rest[0] === "list") {
    for (const t of tools) process.stdout.write(`${t.name.padEnd(30)} ${t.group.padEnd(10)} ${t.title}\n`);
    process.stdout.write(`\n${tools.length} tools\n`);
    return 0;
  }
  if (rest[0] === "call") {
    const name = rest[1];
    if (!name) { process.stderr.write("Usage: toolkit-mcp call <tool> [json-arguments]\n"); return 2; }
    let args: unknown = {};
    try { args = rest[2] ? JSON.parse(rest[2]) : {}; } catch { process.stderr.write("The arguments must be JSON, e.g. '{\"input\": \"hello\"}'\n"); return 2; }
    if (!tools.some((t) => t.name === name)) { process.stderr.write(`Unknown tool: ${name}. Run "toolkit-mcp list".\n`); return 2; }
    const r = await server.callTool(name, args as Record<string, unknown>);
    const text = r.content.map((c) => c.text).join("\n");
    (r.isError ? process.stderr : process.stdout).write(text.endsWith("\n") ? text : text + "\n");
    return r.isError ? 1 : 0;
  }
  if (rest.length) { process.stderr.write(`Unknown command: ${rest[0]}\n\n${HELP}`); return 2; }

  process.stderr.write(`[toolkit-mcp] ${SERVER_VERSION} serving ${tools.length} tools over stdio\n`);
  await server.serve(process.stdin, (line) => process.stdout.write(line));
  return 0;
}

main(process.argv.slice(2)).then((code) => { process.exitCode = code; }, (e) => { process.stderr.write(`${(e as Error)?.stack ?? e}\n`); process.exitCode = 1; });
