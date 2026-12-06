/** A tool as an MCP client sees it, plus the function that runs it. */
export interface JsonSchema {
  type: "object";
  properties: Record<string, Record<string, unknown>>;
  required?: string[];
  additionalProperties?: boolean;
}

export interface Content { type: "text"; text: string }

export interface Result {
  content: Content[];
  isError?: boolean;
}

export type Args = Record<string, unknown>;

export interface Tool {
  name: string;
  title: string;
  description: string;
  /** The group it belongs to, for --groups filtering. */
  group: string;
  inputSchema: JsonSchema;
  /** Reads only: no files are written. */
  readOnly: boolean;
  call: (args: Args) => Promise<Result>;
}

/** A user mistake (bad input, missing file): shown to the agent as a tool error, not a protocol error. */
export class ToolError extends Error {}

export const ok = (text: string): Result => ({ content: [{ type: "text", text }] });
export const fail = (text: string): Result => ({ content: [{ type: "text", text }], isError: true });
