/**
 * A Model Context Protocol server over stdio: JSON-RPC 2.0, one message per line. Only the tools
 * capability is offered. Nothing here opens a network connection.
 */
import { ToolError, type Result, type Tool } from "./types";

export const SERVER_NAME = "toolkit";
export const SERVER_VERSION = "0.1.0";
/** Newest first. A client asking for one of these gets it; otherwise it gets the newest. */
export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

/** Results larger than this are cut, with a note, so one call can't flood the agent's context. */
export const MAX_RESULT_CHARS = 1_000_000;

type Id = string | number | null;
interface Message { jsonrpc?: string; id?: Id; method?: string; params?: Record<string, unknown> }

const INSTRUCTIONS =
  "Local tools for text, data, developer, security, everyday calculations, PDFs and images. " +
  "Everything runs on this computer: no network, no uploads. File arguments are paths on this computer; " +
  "tools that make files write a new file (next to the input by default) and never replace an existing one unless overwrite is true.";

export class McpServer {
  private byName = new Map<string, Tool>();
  private initialized = false;

  constructor(private tools: Tool[], private log: (s: string) => void = () => {}) {
    for (const t of tools) {
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(t.name)) throw new Error(`Bad tool name: ${t.name}`);
      if (this.byName.has(t.name)) throw new Error(`Two tools are named ${t.name}`);
      this.byName.set(t.name, t);
    }
  }

  get toolCount() { return this.tools.length; }

  listing() {
    return this.tools.map((t) => ({
      name: t.name,
      title: t.title,
      description: t.description,
      inputSchema: t.inputSchema,
      annotations: { title: t.title, readOnlyHint: t.readOnly, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }));
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<Result> {
    const tool = this.byName.get(name);
    if (!tool) throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
    try {
      const r = await tool.call(args);
      for (const c of r.content) if (c.text.length > MAX_RESULT_CHARS) c.text = `${c.text.slice(0, MAX_RESULT_CHARS)}\n…(result cut at ${MAX_RESULT_CHARS.toLocaleString("en")} characters; use output_file to save the whole result)`;
      return r;
    } catch (e) {
      // Tool errors go back to the agent as results it can read and correct, not as protocol errors.
      const msg = e instanceof ToolError ? e.message : `${(e as Error)?.message || String(e)}`;
      if (!(e instanceof ToolError)) this.log(`${name} failed: ${(e as Error)?.stack ?? e}`);
      return { content: [{ type: "text", text: msg }], isError: true };
    }
  }

  /** Handles one parsed message; returns the response, or null for notifications. */
  async handle(msg: Message): Promise<object | null> {
    const isRequest = msg.id !== undefined && msg.id !== null && typeof msg.method === "string";
    const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id, result });
    const error = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
    if (msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
      // Responses to requests we never send are ignored; anything else is malformed.
      return msg.id !== undefined && (msg as { result?: unknown; error?: unknown }).result === undefined && (msg as { error?: unknown }).error === undefined ? error(-32600, "Invalid request") : null;
    }
    if (!isRequest) {
      if (msg.method === "notifications/initialized") this.initialized = true;
      return null;
    }
    try {
      switch (msg.method) {
        case "initialize": {
          const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
          return reply({
            protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: SERVER_NAME, title: "Local toolkit", version: SERVER_VERSION },
            instructions: INSTRUCTIONS,
          });
        }
        case "ping":
          return reply({});
        case "tools/list":
          return reply({ tools: this.listing() });
        case "tools/call": {
          const name = msg.params?.name;
          const args = msg.params?.arguments ?? {};
          if (typeof name !== "string") return error(-32602, "params.name must be a string");
          if (typeof args !== "object" || args === null || Array.isArray(args)) return error(-32602, "params.arguments must be an object");
          if (!this.byName.has(name)) return error(-32602, `Unknown tool: ${name}`);
          return reply(await this.callTool(name, args as Record<string, unknown>));
        }
        default:
          return error(-32601, `Method not found: ${msg.method}`);
      }
    } catch (e) {
      return error(-32603, (e as Error)?.message ?? "Internal error");
    }
  }

  /** Runs over a pair of streams until the input ends. Requests are answered as they finish. */
  serve(input: NodeJS.ReadableStream, write: (line: string) => void): Promise<void> {
    let buffer = "";
    const pending = new Set<Promise<void>>();
    const send = (o: object | null) => { if (o) write(JSON.stringify(o) + "\n"); };
    const onLine = (line: string) => {
      if (!line.trim()) return;
      let parsed: unknown;
      try { parsed = JSON.parse(line); } catch { send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }); return; }
      const p = (async () => {
        if (Array.isArray(parsed)) {
          const out = (await Promise.all(parsed.map((m) => this.handle(m as Message)))).filter(Boolean);
          if (out.length) send(out as object);
        } else send(await this.handle(parsed as Message));
      })().catch((e) => this.log(String(e)));
      pending.add(p);
      void p.finally(() => pending.delete(p));
    };
    return new Promise((done) => {
      input.setEncoding?.("utf8");
      input.on("data", (chunk: string) => {
        buffer += chunk;
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).replace(/\r$/, "");
          buffer = buffer.slice(nl + 1);
          onLine(line);
        }
      });
      input.on("end", async () => {
        if (buffer.trim()) onLine(buffer);
        await Promise.all(pending);
        done();
      });
    });
  }
}
