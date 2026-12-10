/**
 * The developer, data, text, security, everyday and government tools, exposed straight from the
 * same specs that drive the web pages: one MCP tool per page (shortcut pages are left out; their
 * settings are options of the main tool).
 */
import { META, type Meta } from "@platform/dev-tools/meta";
import { SPECS, type Opt, type Out, type Spec, type Values } from "@platform/dev-tools/specs";
import { readFile, str, writeFile } from "./files";
import { fail, ok, ToolError, type Args, type JsonSchema, type Tool } from "./types";

const RESERVED = new Set(["input", "input_file", "input2", "input2_file", "file", "output_file", "overwrite"]);

/** Option key as the agent sends it (an option named like a reserved argument gets a prefix). */
const argKey = (o: Opt) => (RESERVED.has(o.key) ? `opt_${o.key}` : o.key);

function optSchema(o: Opt): Record<string, unknown> {
  switch (o.type) {
    case "select":
      return { type: "string", enum: o.choices.map(([v]) => v), default: o.default, description: `${o.label}. ${o.choices.map(([v, l]) => `${JSON.stringify(v)} = ${l}`).join("; ")}.` };
    case "check":
      return { type: "boolean", default: o.default, description: o.label };
    case "number":
      return { type: "number", default: o.default, minimum: o.min, maximum: o.max, description: o.label };
    case "text":
      return { type: "string", default: o.default, description: o.placeholder ? `${o.label} (e.g. ${o.placeholder})` : o.label };
  }
}

function readOption(o: Opt, args: Args): string | number | boolean {
  const v = args[argKey(o)];
  if (v === undefined || v === null) return o.default;
  switch (o.type) {
    case "select": {
      const s = String(v);
      if (!o.choices.some(([c]) => c === s)) throw new ToolError(`"${argKey(o)}" must be one of ${o.choices.map(([c]) => JSON.stringify(c)).join(", ")}.`);
      return s;
    }
    case "check":
      if (typeof v === "boolean") return v;
      if (v === "true" || v === "false") return v === "true";
      throw new ToolError(`"${argKey(o)}" must be true or false.`);
    case "number": {
      const n = typeof v === "number" ? v : Number(v);
      if (!Number.isFinite(n) || n < o.min || n > o.max) throw new ToolError(`"${argKey(o)}" must be a number from ${o.min} to ${o.max}.`);
      return n;
    }
    case "text":
      return String(v);
  }
}

/** The result as plain text an agent can read: the main text, then labelled rows, a table and notes. */
export function render(out: Out): string {
  const parts: string[] = [];
  if (out.text !== undefined && out.text !== "") parts.push(out.text);
  if (out.meter) parts.push(`Strength: ${out.meter.label} (${out.meter.value}/4)`);
  if (out.swatch) parts.push(`Colour: ${out.swatch}`);
  if (out.rows?.length) parts.push(out.rows.map(([k, v]) => `${k}: ${v}`).join("\n"));
  if (out.table) {
    const esc = (c: string) => String(c).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
    const t = out.table;
    parts.push([`| ${t.head.map(esc).join(" | ")} |`, `| ${t.head.map(() => "---").join(" | ")} |`, ...t.rows.map((r) => `| ${r.map(esc).join(" | ")} |`)].join("\n"));
  }
  if (out.note) parts.push(`Note: ${out.note}`);
  return parts.join("\n\n") || "(no result)";
}

function schemaFor(spec: Spec): JsonSchema {
  const properties: JsonSchema["properties"] = {};
  const required: string[] = [];
  if (spec.input === "text") {
    const defaults: Values = Object.fromEntries((spec.options ?? []).map((o) => [o.key, o.default]));
    const sample = typeof spec.sample === "function" ? spec.sample(defaults) : spec.sample;
    properties.input = { type: "string", description: `${spec.inputLabel ?? "Input"}.${sample ? ` Example: ${sample.length > 160 ? sample.slice(0, 160) + "…" : sample}` : ""}` };
    properties.input_file = { type: "string", description: "Instead of input: path of a UTF-8 text file to read the input from." };
  }
  if (spec.second) {
    properties.input2 = { type: "string", description: spec.second.label };
    properties.input2_file = { type: "string", description: `Instead of input2: path of a UTF-8 text file.` };
  }
  if (spec.input === "file") {
    properties.file = { type: "string", description: "Path of the file to read." };
    required.push("file");
  }
  for (const o of spec.options ?? []) properties[argKey(o)] = optSchema(o);
  if (spec.file) {
    properties.output_file = { type: "string", description: "Optional: also save the text result to this path (useful for large results)." };
    properties.overwrite = { type: "boolean", default: false, description: "Replace output_file if it exists." };
  }
  return { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: false };
}

function textArg(args: Args, key: string, fileKey: string): string {
  const path = args[fileKey];
  if (typeof path === "string" && path) {
    if (args[key] !== undefined && args[key] !== "") throw new ToolError(`Give "${key}" or "${fileKey}", not both.`);
    return new TextDecoder("utf-8", { fatal: false }).decode(readFile(path));
  }
  const v = args[key];
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new ToolError(`"${key}" must be a string.`);
  return v;
}

function description(m: Meta, spec: Spec): string {
  const lines = [m.description];
  if (m.limits?.length) lines.push(`Limits: ${m.limits.join(" ")}`);
  if (spec.input === "none") lines.push("Needs no input: set the options.");
  return lines.join("\n");
}

export function devTools(): Tool[] {
  const tools: Tool[] = [];
  for (const m of META) {
    if (m.of) continue;
    const spec = SPECS[m.id];
    if (!spec) continue;
    const inputSchema = schemaFor(spec);
    const known = new Set(Object.keys(inputSchema.properties));
    tools.push({
      name: m.id,
      title: m.name,
      description: description(m, spec),
      group: m.group,
      inputSchema,
      readOnly: !spec.file,
      call: async (args) => {
        const unknown = Object.keys(args).filter((k) => !known.has(k));
        if (unknown.length) throw new ToolError(`Unknown argument${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}. Accepted: ${[...known].join(", ") || "none"}.`);
        const values: Values = {};
        for (const o of spec.options ?? []) values[o.key] = readOption(o, args);
        const input: Parameters<Spec["run"]>[0] = { text: "" };
        if (spec.input === "text") input.text = textArg(args, "input", "input_file");
        if (spec.second) input.text2 = textArg(args, "input2", "input2_file");
        if (spec.input === "file") {
          const path = str(args, "file");
          input.bytes = readFile(path);
          input.name = path.split(/[\\/]/).pop();
        }
        let out: Out;
        try {
          out = await spec.run(input, values);
        } catch (e) {
          return fail((e as Error).message || String(e));
        }
        if (out.error) return fail(out.error);
        let text = render(out);
        const dest = args.output_file;
        if (typeof dest === "string" && dest && spec.file) {
          if (out.text === undefined) throw new ToolError("This result has no text to save.");
          const full = writeFile(dest, out.text, { overwrite: args.overwrite === true, inputs: [args.input_file, args.input2_file].filter((x): x is string => typeof x === "string") });
          text = `Saved to ${full}\n\n${text.length > 4000 ? text.slice(0, 4000) + "\n…(truncated here; the full result is in the file)" : text}`;
        }
        return ok(text);
      },
    });
  }
  return tools;
}
