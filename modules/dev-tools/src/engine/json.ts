/** JSON: format and validate with a precise error position, minify, convert to YAML and TypeScript. */

export class JsonError extends Error {
  constructor(message: string, readonly line: number, readonly column: number) { super(message); }
}

function position(text: string, index: number) {
  const before = text.slice(0, index);
  const line = before.split("\n").length;
  return { line, column: index - before.lastIndexOf("\n") };
}

/** Parses JSON, turning the engine's message into one with a line and column. */
export function parseJson(text: string): unknown {
  if (!text.trim()) throw new JsonError("There is no JSON to read.", 1, 1);
  try {
    return JSON.parse(text);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const m = /position (\d+)/.exec(msg) ?? /at (?:index|char(?:acter)?) (\d+)/i.exec(msg);
    let idx = m ? Number(m[1]) : -1;
    if (idx < 0) { const lc = /line (\d+) column (\d+)/.exec(msg); if (lc) { const lines = text.split("\n"); idx = lines.slice(0, Number(lc[1]) - 1).join("\n").length + (Number(lc[1]) > 1 ? 1 : 0) + Number(lc[2]) - 1; } }
    if (idx < 0) idx = text.length;
    const { line, column } = position(text, Math.min(idx, text.length));
    const hint = /'|‘|’/.test(text) && !/"/.test(text) ? " JSON needs double quotes (\") around text and names." : /,\s*[}\]]/.test(text) ? " JSON doesn't allow a comma before } or ]." : "";
    throw new JsonError(`Invalid JSON at line ${line}, column ${column}: ${msg.replace(/^JSON\.parse: /, "").replace(/ in JSON at position \d+.*$/, "")}.${hint}`, line, column);
  }
}

function sortDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortDeep);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortDeep((v as Record<string, unknown>)[k])]));
  return v;
}

export function formatJson(text: string, indent: number | "\t" = 2, sortKeys = false): string {
  const v = parseJson(text);
  return JSON.stringify(sortKeys ? sortDeep(v) : v, null, indent);
}

export const minifyJson = (text: string) => JSON.stringify(parseJson(text));

const YAML_PLAIN = /^[A-Za-z_][\w ./-]*$/;
const YAML_RESERVED = /^(true|false|yes|no|on|off|null|~|y|n)$/i;

function yamlScalar(v: unknown): string {
  if (v === null) return "null";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : v > 0 ? ".inf" : v < 0 ? "-.inf" : ".nan";
  if (typeof v === "boolean") return String(v);
  const s = String(v);
  if (s && YAML_PLAIN.test(s) && !YAML_RESERVED.test(s) && !/\s$/.test(s) && !/^\d/.test(s) && !s.includes(": ") && !s.includes(" #")) return s;
  return JSON.stringify(s);
}

const yamlKey = (k: string) => (YAML_PLAIN.test(k) && !YAML_RESERVED.test(k) && !k.includes(": ") ? k : JSON.stringify(k));

/** Writes a JSON value as block-style YAML 1.2 (strings are quoted whenever they could be misread). */
export function toYaml(v: unknown, indent = 0): string {
  const pad = " ".repeat(indent);
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    return v.map((x) => {
      if (x && typeof x === "object" && Object.keys(x).length) {
        const inner = toYaml(x, indent + 2);
        return `${pad}- ${inner.slice(indent + 2)}`;
      }
      return `${pad}- ${x && typeof x === "object" ? (Array.isArray(x) ? "[]" : "{}") : yamlScalar(x)}`;
    }).join("\n");
  }
  if (v && typeof v === "object") {
    const keys = Object.keys(v);
    if (!keys.length) return "{}";
    return keys.map((k) => {
      const x = (v as Record<string, unknown>)[k];
      if (x && typeof x === "object" && Object.keys(x).length) return `${pad}${yamlKey(k)}:\n${toYaml(x, Array.isArray(x) ? indent : indent + 2)}`;
      return `${pad}${yamlKey(k)}: ${x && typeof x === "object" ? (Array.isArray(x) ? "[]" : "{}") : yamlScalar(x)}`;
    }).join("\n");
  }
  return pad + yamlScalar(v);
}

export const jsonToYaml = (text: string) => toYaml(parseJson(text)) + "\n";

const pascal = (s: string) => s.replace(/(^|[^A-Za-z0-9]+)([A-Za-z0-9])/g, (_, __, c: string) => c.toUpperCase()).replace(/^\d/, "_$&") || "Item";
const singular = (s: string) => (s.endsWith("ies") ? s.slice(0, -3) + "y" : s.endsWith("s") && !s.endsWith("ss") ? s.slice(0, -1) : s + "Item");

/** TypeScript interfaces describing a JSON value. Keys missing from some array items become optional. */
export function jsonToTypescript(text: string, rootName = "Root"): string {
  const value = parseJson(text);
  const out: string[] = [];
  const used = new Set<string>();
  const unique = (n: string) => { let name = n, i = 2; while (used.has(name)) name = `${n}${i++}`; used.add(name); return name; };

  const typeOf = (values: unknown[], name: string): string => {
    const kinds = new Set<string>();
    const objects: Record<string, unknown>[] = [];
    const arrays: unknown[] = [];
    for (const v of values) {
      if (v === null) kinds.add("null");
      else if (Array.isArray(v)) { arrays.push(...v); kinds.add("array"); }
      else if (typeof v === "object") objects.push(v as Record<string, unknown>);
      else kinds.add(typeof v);
    }
    const parts: string[] = [];
    if (objects.length) parts.push(iface(objects, name));
    if (kinds.has("array")) {
      const inner = arrays.length ? typeOf(arrays, singular(name)) : "unknown";
      parts.push(inner.includes(" | ") ? `(${inner})[]` : `${inner}[]`);
    }
    for (const k of ["string", "number", "boolean", "null"]) if (kinds.has(k)) parts.push(k);
    return parts.join(" | ") || "unknown";
  };

  const iface = (objects: Record<string, unknown>[], name: string): string => {
    const n = unique(pascal(name));
    const keys = [...new Set(objects.flatMap((o) => Object.keys(o)))];
    const lines = keys.map((k) => {
      const present = objects.filter((o) => k in o);
      const t = typeOf(present.map((o) => o[k]), k);
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${key}${present.length < objects.length ? "?" : ""}: ${t};`;
    });
    out.push(`export interface ${n} {\n${lines.join("\n")}\n}`);
    return n;
  };

  const t = typeOf([value], rootName);
  if (!(value && typeof value === "object" && !Array.isArray(value))) out.push(`export type ${unique(pascal(rootName) + "Value")} = ${t};`);
  return out.reverse().join("\n\n") + "\n";
}
