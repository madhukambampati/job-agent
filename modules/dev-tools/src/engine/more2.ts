/** Third batch: CSV and JSON data tools, developer converters, text clean-up, ID checks, certificates and calculators. */
import { parseLocaleNumber } from "@platform/i18n/numbers";
import { detectDelimiter, flattenFields, parseCsv, writeCsv, type Delimiter } from "./csv";
import { parseJson } from "./json";
import { tokenize } from "./xml";
import { stripHtml } from "./more";

// ---------------------------------------------------------------- CSV

export interface Table { head: string[] | null; rows: string[][]; delimiter: Delimiter }

export function readTable(text: string, header = true, delimiter: Delimiter | "auto" = "auto"): Table {
  const d = delimiter === "auto" ? detectDelimiter(text) : delimiter;
  const all = parseCsv(text, d).filter((r) => r.some((c) => c !== ""));
  if (!all.length) throw new Error("No rows found.");
  return header ? { head: all[0]!, rows: all.slice(1), delimiter: d } : { head: null, rows: all, delimiter: d };
}

export const writeTable = (t: Table, d: Delimiter = t.delimiter, safe = true) => writeCsv(t.head ? [t.head, ...t.rows] : t.rows, d, safe);

/** A column given as a 1-based number or a header name (case-insensitive). */
export function columnIndex(t: Table, col: string): number {
  const c = col.trim();
  if (/^\d+$/.test(c)) { const i = Number(c) - 1; const w = Math.max(t.head?.length ?? 0, ...t.rows.map((r) => r.length)); if (i < 0 || i >= w) throw new Error(`There is no column ${c}; the table has ${w}.`); return i; }
  const i = t.head?.findIndex((h) => h.trim().toLowerCase() === c.toLowerCase()) ?? -1;
  if (i < 0) throw new Error(t.head ? `No column is named "${c}". Your columns are: ${t.head.join(", ")}. Change the column option above to one of these.` : "Without a header row, give the column as a number (1 is the first).");
  return i;
}

const num = (s: string) => { const t = s.trim().replace(/,/g, ""); return t !== "" && Number.isFinite(Number(t)) ? Number(t) : NaN; };
const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

export function sortTable(t: Table, col: string, o: { descending?: boolean; as?: "auto" | "text" | "number" } = {}): Table {
  const i = columnIndex(t, col);
  const numeric = o.as === "number" || (o.as !== "text" && t.rows.every((r) => (r[i] ?? "").trim() === "" || !Number.isNaN(num(r[i] ?? ""))));
  const rows = [...t.rows].sort((a, b) => {
    const x = a[i] ?? "", y = b[i] ?? "";
    if (x.trim() === "" || y.trim() === "") return (x.trim() === "" ? 1 : 0) - (y.trim() === "" ? 1 : 0); // empty cells last
    const r = numeric ? num(x) - num(y) : collator.compare(x, y);
    return o.descending ? -r : r;
  });
  return { ...t, rows };
}

export function selectColumns(t: Table, cols: string, mode: "keep" | "remove"): Table {
  const list = cols.split(",").map((c) => c.trim()).filter(Boolean);
  if (!list.length) throw new Error("List the columns, separated by commas (names or numbers).");
  const idx = list.map((c) => columnIndex(t, c));
  const width = Math.max(t.head?.length ?? 0, ...t.rows.map((r) => r.length));
  const pick = mode === "keep" ? idx : [...Array(width).keys()].filter((i) => !idx.includes(i));
  const f = (r: string[]) => pick.map((i) => r[i] ?? "");
  return { ...t, head: t.head && f(t.head), rows: t.rows.map(f) };
}

export function dedupeTable(t: Table, col?: string): { table: Table; removed: number } {
  const i = col?.trim() ? columnIndex(t, col) : -1;
  const seen = new Set<string>();
  const rows = t.rows.filter((r) => { const k = i >= 0 ? (r[i] ?? "").trim().toLowerCase() : JSON.stringify(r.map((c) => c.trim())); if (seen.has(k)) return false; seen.add(k); return true; });
  return { table: { ...t, rows }, removed: t.rows.length - rows.length };
}

export function transposeTable(rows: string[][]): string[][] {
  const w = Math.max(...rows.map((r) => r.length));
  return [...Array(w).keys()].map((c) => rows.map((r) => r[c] ?? ""));
}

export type FilterOp = "contains" | "equals" | "not-contains" | "starts" | "greater" | "less" | "empty" | "not-empty";

export function filterTable(t: Table, col: string, op: FilterOp, value: string, caseSensitive = false): Table {
  const i = columnIndex(t, col);
  const norm = (s: string) => (caseSensitive ? s : s.toLowerCase());
  const v = norm(value.trim());
  const test = (cell: string) => {
    const c = norm(cell.trim());
    switch (op) {
      case "contains": return c.includes(v);
      case "not-contains": return !c.includes(v);
      case "equals": return c === v;
      case "starts": return c.startsWith(v);
      case "greater": return num(cell) > num(value);
      case "less": return num(cell) < num(value);
      case "empty": return c === "";
      case "not-empty": return c !== "";
    }
  };
  return { ...t, rows: t.rows.filter((r) => test(r[i] ?? "")) };
}

const sqlId = (s: string, dialect: "standard" | "mysql") => (dialect === "mysql" ? "`" + s.replace(/`/g, "``") + "`" : '"' + s.replace(/"/g, '""') + '"');

/** INSERT statements from CSV. Numbers stay numbers; empty cells become NULL if asked; text is quoted with '' escaping. */
/** Column names made unique and non-empty: a second "id" becomes "id_2". */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((n, i) => {
    const base = n.trim() || `column${i + 1}`;
    let name = base;
    for (let k = 2; used.has(name.toLowerCase()); k++) name = `${base}_${k}`;
    used.add(name.toLowerCase());
    return name;
  });
}

export function tableToSql(t: Table, table: string, o: { dialect?: "standard" | "mysql"; nulls?: boolean; create?: boolean; batch?: number } = {}): string {
  const d = o.dialect ?? "standard";
  const head = uniqueNames(t.head ?? t.rows[0]!.map((_, i) => `column${i + 1}`));
  const width = head.length;
  // A column is numeric only if every value is a plain number; 007 or 0123 keep their zeros as text.
  const isNum = head.map((_, i) => t.rows.length > 0 && t.rows.some((r) => (r[i] ?? "").trim() !== "") && t.rows.every((r) => (r[i] ?? "").trim() === "" || /^-?(0|[1-9]\d*)(\.\d+)?$/.test((r[i] ?? "").trim())));
  const val = (s: string | undefined, i: number) => { const v = (s ?? "").trim(); if (v === "" && o.nulls !== false) return "NULL"; return isNum[i] && v !== "" ? v : `'${(s ?? "").replace(/'/g, "''")}'`; };
  const out: string[] = [];
  if (o.create) out.push(`CREATE TABLE ${sqlId(table, d)} (\n${head.map((h, i) => `  ${sqlId(h, d)} ${isNum[i] ? (t.rows.every((r) => !/\./.test(r[i] ?? "")) ? "INTEGER" : "NUMERIC") : "TEXT"}`).join(",\n")}\n);`);
  const cols = head.map((h) => sqlId(h, d)).join(", ");
  const batch = Math.max(1, o.batch ?? 1);
  for (let s = 0; s < t.rows.length; s += batch) {
    const vals = t.rows.slice(s, s + batch).map((r) => `(${[...Array(width).keys()].map((i) => val(r[i], i)).join(", ")})`);
    out.push(`INSERT INTO ${sqlId(table, d)} (${cols}) VALUES ${batch > 1 ? "\n  " + vals.join(",\n  ") : vals[0]};`);
  }
  return out.join("\n") + "\n";
}

export interface ColumnSummary { name: string; filled: number; empty: number; unique: number; type: string; min?: string; max?: string; mean?: string }

export function summarizeTable(t: Table): ColumnSummary[] {
  const width = Math.max(t.head?.length ?? 0, ...t.rows.map((r) => r.length));
  return [...Array(width).keys()].map((i) => {
    const cells = t.rows.map((r) => (r[i] ?? "").trim());
    const filled = cells.filter((c) => c !== "");
    const nums = filled.map(num);
    const numeric = filled.length > 0 && nums.every((n) => !Number.isNaN(n));
    const dates = !numeric && filled.length > 0 && filled.every((c) => /^\d{4}-\d{2}-\d{2}/.test(c) && !Number.isNaN(Date.parse(c)));
    const r = (x: number) => String(Math.round(x * 1000) / 1000);
    const base: ColumnSummary = { name: t.head?.[i] ?? `Column ${i + 1}`, filled: filled.length, empty: cells.length - filled.length, unique: new Set(filled).size, type: numeric ? "Number" : dates ? "Date" : filled.length ? "Text" : "Empty" };
    if (numeric) return { ...base, min: r(Math.min(...nums)), max: r(Math.max(...nums)), mean: r(nums.reduce((a, b) => a + b, 0) / nums.length) };
    if (dates) { const s = [...filled].sort(); return { ...base, min: s[0], max: s[s.length - 1] }; }
    return base;
  });
}

export function markdownTableToRows(md: string): string[][] {
  const lines = md.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.startsWith("|") || /\|/.test(l));
  if (!lines.length) throw new Error("No Markdown table found (rows look like | a | b |).");
  const split = (l: string) => {
    const s = l.replace(/^\|/, "").replace(/\|$/, "");
    const cells: string[] = []; let cur = "";
    for (let i = 0; i < s.length; i++) { if (s[i] === "\\" && s[i + 1] === "|") { cur += "|"; i++; } else if (s[i] === "|") { cells.push(cur.trim()); cur = ""; } else cur += s[i]; }
    cells.push(cur.trim());
    return cells;
  };
  return lines.filter((l) => !/^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?$/.test(l)).map(split);
}

/** Tables in HTML, each as rows of cell text. Colspan and rowspan are not expanded. */
/** A table cell's text: line breaks and block elements (<br>, <p>, <div>, <li>) become new lines. */
function cellText(cell: string): string {
  const marked = cell.replace(/<br\s*\/?>/gi, "\u0000").replace(/<\/(p|div|li|h[1-6])\s*>/gi, "\u0000");
  return stripHtml(marked, false).split("\u0000").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n");
}

export function htmlTables(html: string): string[][][] {
  const tables = html.match(/<table\b[\s\S]*?<\/table\s*>/gi) ?? [];
  if (!tables.length) throw new Error("No <table> found in this HTML.");
  return tables.map((t) => (t.match(/<tr\b[\s\S]*?(?=<tr\b|<\/table|<\/tbody|<\/thead|<\/tfoot)/gi) ?? []).map((tr) => (tr.match(/<t[dh]\b[^>]*>[\s\S]*?(?=<t[dh]\b|<\/tr|$)/gi) ?? []).map(cellText)).filter((r) => r.length));
}

// ---------------------------------------------------------------- JSON

export function flattenJson(v: unknown, sep = "."): Record<string, unknown> {
  if (!v || typeof v !== "object") throw new Error("Give a JSON object or array to flatten.");
  return flattenFields(v, sep, false);
}

export function unflattenJson(v: unknown, sep = "."): unknown {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("Give a flat JSON object, such as {\"a.b\": 1}.");
  const root: Record<string, unknown> = Object.create(null);
  const containers = new Set<unknown>();
  for (const [key, val] of Object.entries(v)) {
    const parts = key.split(sep);
    let cur: Record<string, unknown> = root;
    for (const [i, part] of parts.entries()) {
      const last = i === parts.length - 1;
      const array = /^(0|[1-9]\d*)$/.test(parts[i + 1] ?? "");
      if (Object.hasOwn(cur, part)) {
        if (last || !containers.has(cur[part]) || Array.isArray(cur[part]) !== array) {
          throw new Error('Conflicting field paths. Rename "' + key + '" or change the separator.');
        }
      } else if (last) {
        cur[part] = val;
      } else {
        cur[part] = array ? [] : Object.create(null);
        containers.add(cur[part]);
      }
      if (!last) cur = cur[part] as Record<string, unknown>;
    }
  }
  // Reject sparse arrays rather than inventing null entries or dropping out-of-range keys.
  for (const item of containers) {
    if (Array.isArray(item) && Object.keys(item).length !== item.length) throw new Error("Array positions must start at 0 with no gaps.");
  }
  return root;
}

/** A small path language: a.b[0].c, ["key with space"], [*] for every item, .. not supported. */
export function jsonQuery(v: unknown, path: string): unknown[] {
  const p = path.trim().replace(/^\$\.?/, "");
  const steps: (string | number | "*")[] = [];
  const re = /\[(\d+|\*|"(?:[^"\\]|\\.)*"|'[^']*')\]|\.?([^.[\]]+)/g;
  let m: RegExpExecArray | null;
  let pos = 0;
  while ((m = re.exec(p))) {
    if (m.index !== pos) throw new Error(`Can't read the path near "${p.slice(pos)}".`);
    pos = re.lastIndex;
    if (m[2] !== undefined) steps.push(m[2] === "*" ? "*" : m[2]);
    else { const s = m[1]!; steps.push(s === "*" ? "*" : /^\d+$/.test(s) ? Number(s) : s[0] === '"' ? (JSON.parse(s) as string) : s.slice(1, -1)); }
  }
  if (pos !== p.length) throw new Error(`Can't read the path near "${p.slice(pos)}".`);
  let cur: unknown[] = [v];
  for (const s of steps) {
    const next: unknown[] = [];
    for (const x of cur) {
      if (s === "*") { if (x && typeof x === "object") next.push(...Object.values(x)); }
      else if (x && typeof x === "object" && s in (x as object)) next.push((x as Record<string | number, unknown>)[s]);
    }
    cur = next;
  }
  return cur;
}

export function ndjsonToJson(text: string): unknown[] {
  return text.split(/\r?\n/).map((l, i) => [l.trim(), i] as const).filter(([l]) => l).map(([l, i]) => { try { return parseJson(l); } catch (e) { throw new Error("Line " + (i + 1) + ": " + (e as Error).message); } });
}

export function jsonToNdjson(v: unknown): string {
  if (!Array.isArray(v)) throw new Error("Give a JSON array; each item becomes one line.");
  return v.map((x) => JSON.stringify(x)).join("\n") + "\n";
}

/** JSON Schema (draft 2020-12) describing an example. Keys present in every object of an array are required. */
export function jsonSchema(v: unknown, title = "Root"): Record<string, unknown> {
  const infer = (x: unknown): Record<string, unknown> => {
    if (x === null) return { type: "null" };
    if (Array.isArray(x)) {
      if (!x.length) return { type: "array", items: {} };
      const objs = x.filter((i) => i && typeof i === "object" && !Array.isArray(i)) as Record<string, unknown>[];
      if (objs.length === x.length) {
        const keys = [...new Set(objs.flatMap((o) => Object.keys(o)))];
        const props = Object.fromEntries(keys.map((k) => [k, merge(objs.filter((o) => k in o).map((o) => infer(o[k])))]));
        return { type: "array", items: { type: "object", properties: props, required: keys.filter((k) => objs.every((o) => k in o)) } };
      }
      return { type: "array", items: merge(x.map(infer)) };
    }
    if (typeof x === "object") { const o = x as Record<string, unknown>; return { type: "object", properties: Object.fromEntries(Object.entries(o).map(([k, c]) => [k, infer(c)])), required: Object.keys(o) }; }
    if (typeof x === "number") return { type: Number.isInteger(x) ? "integer" : "number" };
    if (typeof x === "string") {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(x)) return { type: "string", format: "date-time" };
      if (/^\d{4}-\d{2}-\d{2}$/.test(x)) return { type: "string", format: "date" };
      if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x)) return { type: "string", format: "email" };
      if (/^https?:\/\//.test(x)) return { type: "string", format: "uri" };
      return { type: "string" };
    }
    return { type: typeof x };
  };
  const merge = (list: Record<string, unknown>[]): Record<string, unknown> => {
    const uniq = [...new Map(list.map((s) => [JSON.stringify(s), s])).values()];
    if (uniq.length === 1) return uniq[0]!;
    const types = uniq.map((s) => s.type);
    if (types.every((t) => t === "integer" || t === "number")) return { type: "number" };
    if (uniq.every((s) => s.type === "string")) return { type: "string" };
    return { anyOf: uniq };
  };
  return { $schema: "https://json-schema.org/draft/2020-12/schema", title, ...infer(v) };
}

export interface XmlJsonOptions { attrPrefix?: string; textKey?: string; types?: boolean }

const XML_ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const xmlDecode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : XML_ENT[e.toLowerCase()] ?? m));

/** XML to JSON: attributes become "@name", repeated elements become arrays, text-only elements become strings. */
export function xmlToJson(xml: string, o: XmlJsonOptions = {}): unknown {
  const ap = o.attrPrefix ?? "@", tk = o.textKey ?? "#text";
  const scalar = (s: string): unknown => (o.types && /^-?\d+(\.\d+)?$/.test(s) && !/^-?0\d/.test(s) ? Number(s) : o.types && (s === "true" || s === "false") ? s === "true" : s);
  type Node = { name: string; attrs: Record<string, unknown>; kids: [string, unknown][]; text: string };
  const attrsOf = (raw: string) => { const a: Record<string, unknown> = {}; for (const m of raw.matchAll(/([^\s=/<>]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) a[ap + m[1]] = scalar(xmlDecode(m[3] ?? m[4] ?? "")); return a; };
  const toValue = (n: Node): unknown => {
    const text = n.text.trim();
    if (!n.kids.length && !Object.keys(n.attrs).length) return text === "" ? null : scalar(text);
    const obj: Record<string, unknown> = { ...n.attrs };
    const groups = new Map<string, unknown[]>();
    for (const [k, v] of n.kids) groups.set(k, [...(groups.get(k) ?? []), v]);
    for (const [k, list] of groups) obj[k] = list.length > 1 ? list : list[0];
    if (text) obj[tk] = scalar(text);
    return obj;
  };
  const stack: Node[] = [{ name: "", attrs: {}, kids: [], text: "" }];
  for (const t of tokenize(xml.trim())) {
    const top = stack[stack.length - 1]!;
    if (t.kind === "open") stack.push({ name: t.name!, attrs: attrsOf(t.raw.slice(t.name!.length + 1)), kids: [], text: "" });
    else if (t.kind === "self") top.kids.push([t.name!, toValue({ name: t.name!, attrs: attrsOf(t.raw.slice(t.name!.length + 1, -2)), kids: [], text: "" })]);
    else if (t.kind === "close") {
      const n = stack.pop()!;
      if (n.name !== t.name || stack.length === 0) throw new Error(`</${t.name}> doesn't match the open <${n.name || "(none)"}>.`);
      stack[stack.length - 1]!.kids.push([n.name, toValue(n)]);
    } else if (t.kind === "text") top.text += xmlDecode(t.raw);
    else if (t.kind === "cdata") top.text += t.raw.slice(9, -3);
  }
  if (stack.length !== 1) throw new Error(`<${stack[stack.length - 1]!.name}> is never closed.`);
  const root = stack[0]!;
  if (root.kids.length !== 1) throw new Error("XML needs exactly one root element.");
  return { [root.kids[0]![0]]: root.kids[0]![1] };
}

// ---------------------------------------------------------------- Developer

const SQL_BREAK = ["SELECT", "FROM", "WHERE", "GROUP BY", "ORDER BY", "HAVING", "LIMIT", "OFFSET", "UNION ALL", "UNION", "INSERT INTO", "VALUES", "UPDATE", "SET", "DELETE FROM", "LEFT JOIN", "RIGHT JOIN", "INNER JOIN", "FULL JOIN", "CROSS JOIN", "JOIN", "ON", "WITH", "RETURNING"];
const SQL_KW = new Set("select from where group by order having limit offset union all insert into values update set delete join left right inner outer full cross on and or not in is null as distinct case when then else end like between exists asc desc with create table primary key returning count sum avg min max coalesce".split(" "));

/** A readable layout for SQL: keywords upper case, main clauses on new lines, AND/OR indented. Strings and comments are kept. */
export function formatSql(sql: string, upper = true): string {
  const toks = sql.match(/'(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|--[^\n]*|\/\*[\s\S]*?\*\/|\d+(?:\.\d+)?|[A-Za-z_][\w$]*|<=|>=|<>|!=|::|[(),;.*=<>+\-/%]|\s+|\S/g) ?? [];
  const words = toks.filter((t) => !/^\s+$/.test(t));
  let out = "", depth = 0;
  const nl = () => { out = out.trimEnd() + "\n" + "  ".repeat(depth); };
  for (let i = 0; i < words.length; i++) {
    let w = words[i]!;
    const low = w.toLowerCase();
    if (SQL_KW.has(low) && upper) w = w.toUpperCase();
    const two = (words[i + 1] ?? "").toLowerCase();
    const pair = `${low} ${two}`.toUpperCase();
    const phrase = SQL_BREAK.find((k) => k === pair || k === low.toUpperCase());
    if (phrase && phrase.includes(" ") && phrase === pair) { nl(); out += (upper ? pair : `${words[i]} ${words[i + 1]}`) + " "; i++; continue; }
    if (phrase && !["ON"].includes(phrase)) { if (out.trim()) nl(); out += w + " "; continue; }
    if (low === "on") { out += w + " "; continue; }
    if (low === "and" || low === "or") { nl(); out += "  " + w + " "; continue; }
    if (w === "(") { out += "("; depth++; continue; }
    if (w === ")") { depth = Math.max(0, depth - 1); out = out.trimEnd() + ") "; continue; }
    if (w === ",") { out = out.trimEnd() + ", "; continue; }
    if (w === ";") { out = out.trimEnd() + ";\n\n"; depth = 0; continue; }
    if (w === ".") { out = out.trimEnd() + "."; continue; }
    if (out.endsWith(".")) { out += w; out += " "; continue; }
    if (w.startsWith("--")) { out += w; nl(); continue; }
    out += w + " ";
  }
  return out.replace(/[ \t]+$/gm, "").replace(/\( /g, "(").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(bytes: Uint8Array, pad = true): string {
  let bits = 0, val = 0, out = "";
  for (const b of bytes) { val = (val << 8) | b; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return pad ? out.padEnd(Math.ceil(out.length / 8) * 8, "=") : out;
}

export function base32Decode(s: string): Uint8Array {
  const input = s.replace(/\s/g, "");
  if (!/^[A-Za-z2-7]*={0,6}$/.test(input)) throw new Error("Base32 uses A–Z and 2–7, with padding only at the end.");
  const c = input.replace(/=+$/, "").toUpperCase();
  const padding = input.length - c.length;
  if ((s.length && !c.length) || ![0, 2, 4, 5, 7].includes(c.length % 8)) throw new Error("Incomplete Base32 input. Check the final group.");
  if (padding && input.length % 8 !== 0) throw new Error("Incorrect Base32 padding. Finish the 8-character group or omit padding.");
  let bits = 0, val = 0;
  const out: number[] = [];
  for (const ch of c) { val = (val << 5) | B32.indexOf(ch); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  if (val & ((1 << bits) - 1)) throw new Error("Invalid Base32 input. The unused final bits must be zero.");
  return new Uint8Array(out);
}

export type EscapeStyle = "js" | "es6" | "html" | "css" | "python";

export function unicodeEscape(text: string, style: EscapeStyle, all = false): string {
  return [...text].map((c) => {
    const cp = c.codePointAt(0)!;
    if (!all && cp >= 0x20 && cp < 0x7f) return c;
    const h = cp.toString(16).toUpperCase();
    switch (style) {
      case "es6": return `\\u{${h}}`;
      case "html": return `&#x${h};`;
      case "css": return `\\${h} `;
      case "python": return cp > 0xffff ? `\\U${h.padStart(8, "0")}` : `\\u${h.padStart(4, "0")}`;
      default: return c.split("").map((u) => `\\u${u.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`).join("");
    }
  }).join("");
}

export function unicodeUnescape(text: string): string {
  return text
    .replace(/\\u\{([0-9a-f]{1,6})\}/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\\U([0-9a-f]{8})/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/(?:\\u[0-9a-f]{4})+/gi, (m) => String.fromCharCode(...m.split("\\u").slice(1).map((h) => parseInt(h, 16))))
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)));
}

// Punycode (RFC 3492).
const PB = 36, TMIN = 1, TMAX = 26, SKEW = 38, DAMP = 700;
const adapt = (delta: number, n: number, first: boolean) => { delta = first ? Math.floor(delta / DAMP) : delta >> 1; delta += Math.floor(delta / n); let k = 0; while (delta > ((PB - TMIN) * TMAX) >> 1) { delta = Math.floor(delta / (PB - TMIN)); k += PB; } return k + Math.floor(((PB - TMIN + 1) * delta) / (delta + SKEW)); };
const digit = (d: number) => String.fromCharCode(d + 22 + 75 * Number(d < 26));

function punyEncode(input: string): string {
  const cps = [...input].map((c) => c.codePointAt(0)!);
  let out = cps.filter((c) => c < 0x80).map((c) => String.fromCharCode(c)).join("");
  const b = out.length; let h = b;
  if (b) out += "-";
  let n = 128, delta = 0, bias = 72;
  while (h < cps.length) {
    const m = Math.min(...cps.filter((c) => c >= n));
    delta += (m - n) * (h + 1); n = m;
    for (const c of cps) {
      if (c < n) delta++;
      if (c === n) {
        let q = delta;
        for (let k = PB; ; k += PB) { const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias; if (q < t) break; out += digit(t + ((q - t) % (PB - t))); q = Math.floor((q - t) / (PB - t)); }
        out += digit(q); bias = adapt(delta, h + 1, h === b); delta = 0; h++;
      }
    }
    delta++; n++;
  }
  return out;
}

function punyDecode(input: string): string {
  const out: number[] = [];
  const d = input.lastIndexOf("-");
  for (const c of input.slice(0, Math.max(0, d))) out.push(c.charCodeAt(0));
  let n = 128, i = 0, bias = 72;
  for (let p = d > 0 ? d + 1 : 0; p < input.length;) {
    const old = i; let w = 1;
    for (let k = PB; ; k += PB) {
      if (p >= input.length) throw new Error("This Punycode is cut short.");
      const c = input.charCodeAt(p++);
      const dg = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : PB;
      if (dg >= PB) throw new Error("This isn't valid Punycode.");
      i += dg * w; const t = k <= bias ? TMIN : k >= bias + TMAX ? TMAX : k - bias;
      if (dg < t) break; w *= PB - t;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1)); i %= out.length + 1;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export function domainToAscii(d: string): string {
  const ascii = d.trim().toLowerCase().replace(/\.$/, "").split(".").map((l) => ([...l].every((c) => c.codePointAt(0)! <= 0x7f) ? l : "xn--" + punyEncode(l.normalize("NFC")))).join(".");
  if (ascii.length > 253 || ascii.split(".").some((l) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(l))) throw new Error("Enter a valid domain name, without a URL, path or query string.");
  try { if (new URL(`https://${ascii}`).hostname !== ascii) throw new Error(); }
  catch { throw new Error("This isn't a valid domain name or Punycode label."); }
  return ascii;
}
export const domainToUnicode = (d: string) => domainToAscii(d).split(".").map((l) => (/^xn--/i.test(l) ? punyDecode(l.slice(4)) : l)).join(".");

export interface Subnet { network: string; broadcast: string | null; mask: string; wildcard: string; prefix: number; first: string; last: string; hosts: number; total: number; kind: string; binaryMask: string }

const ipToInt = (ip: string) => { const p = ip.trim().split("."); if (p.length !== 4 || !p.every((x) => /^\d{1,3}$/.test(x) && Number(x) <= 255)) throw new Error(`"${ip}" isn't an IPv4 address.`); return p.reduce((a, x) => a * 256 + Number(x), 0); };
const intToIp = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".");

/** IPv4 subnet from CIDR (10.0.0.5/24) or address plus mask (10.0.0.5 255.255.255.0). */
export function subnet(input: string): Subnet {
  const m = /^\s*([\d.]+)\s*(?:\/\s*(\d{1,2})|\s+([\d.]+))\s*$/.exec(input);
  if (!m) throw new Error("Type an address with a prefix, such as 192.168.1.10/24, or an address and a mask.");
  const ip = ipToInt(m[1]!);
  let prefix: number;
  if (m[2] !== undefined) { prefix = Number(m[2]); if (prefix > 32) throw new Error("The prefix is 0 to 32."); }
  else { const mask = ipToInt(m[3]!); const bin = mask.toString(2).padStart(32, "0"); if (!/^1*0*$/.test(bin)) throw new Error("That mask isn't valid: its 1 bits must come first."); prefix = bin.indexOf("0") < 0 ? 32 : bin.indexOf("0"); }
  const size = 2 ** (32 - prefix);
  const network = Math.floor(ip / size) * size, broadcast = network + size - 1;
  const maskInt = 2 ** 32 - size;
  // Classify the address the user entered, even when the CIDR spans multiple ranges.
  const a = ip >>> 24, b = (ip >>> 16) & 255, c = (ip >>> 8) & 255;
  const kind =
    a === 10 || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) ? "Private (RFC 1918)" :
    a === 0 ? "This network" :
    a === 127 ? "Loopback" :
    a === 169 && b === 254 ? "Link-local" :
    a === 100 && b >= 64 && b < 128 ? "Shared (carrier-grade NAT)" :
    (a === 192 && b === 0 && c === 2) || (a === 198 && b === 51 && c === 100) ||
      (a === 203 && b === 0 && c === 113) ? "Documentation (RFC 5737)" :
    a === 198 && (b === 18 || b === 19) ? "Benchmarking" :
    a === 192 && b === 0 && c === 0 ? "IETF protocol assignments" :
    a === 192 && b === 88 && c === 99 ? "Deprecated 6to4 relay range" :
    ip === 0xffffffff ? "Limited broadcast" :
    a >= 224 && a < 240 ? "Multicast" : a >= 240 ? "Reserved" : "Public";
  return { network: intToIp(network), broadcast: prefix >= 31 ? null : intToIp(broadcast), mask: intToIp(maskInt), wildcard: intToIp(size - 1), prefix, first: prefix >= 31 ? intToIp(network) : intToIp(network + 1), last: prefix >= 31 ? intToIp(broadcast) : intToIp(broadcast - 1), hosts: prefix === 32 ? 1 : prefix === 31 ? 2 : size - 2, total: size, kind, binaryMask: maskInt.toString(2).padStart(32, "0").replace(/(.{8})(?=.)/g, "$1.") };
}

export interface SemVer { raw: string; major: number; minor: number; patch: number; pre: (string | number)[] }

export function parseSemver(v: string): SemVer {
  const m = /^\s*v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?\s*$/.exec(v);
  if (!m) throw new Error(`"${v.trim()}" isn't a semantic version (like 1.4.2 or 2.0.0-beta.1).`);
  return { raw: v.trim(), major: +m[1]!, minor: +m[2]!, patch: +m[3]!, pre: m[4] ? m[4].split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p)) : [] };
}

export function compareSemver(a: SemVer, b: SemVer): number {
  for (const k of ["major", "minor", "patch"] as const) if (a[k] !== b[k]) return a[k] - b[k];
  if (!a.pre.length || !b.pre.length) return (b.pre.length ? 1 : 0) - (a.pre.length ? 1 : 0);
  for (let i = 0; i < Math.max(a.pre.length, b.pre.length); i++) {
    const x = a.pre[i], y = b.pre[i];
    if (x === undefined) return -1; if (y === undefined) return 1;
    if (x === y) continue;
    if (typeof x === "number" && typeof y === "number") return x - y;
    if (typeof x === "number") return -1; if (typeof y === "number") return 1;
    return x < y ? -1 : 1;
  }
  return 0;
}

export function queryToJson(qs: string): Record<string, string | string[]> {
  const s = qs.trim().replace(/^[^?]*\?/, "").replace(/#.*$/, "");
  const p = new URLSearchParams(s);
  const out: Record<string, string | string[]> = {};
  for (const k of new Set(p.keys())) { const all = p.getAll(k); out[k] = all.length > 1 ? all : all[0]!; }
  return out;
}

export function jsonToQuery(v: unknown): string {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("Give a JSON object, such as {\"q\": \"tea\", \"page\": 2}.");
  const p = new URLSearchParams();
  for (const [k, x] of Object.entries(v)) for (const item of Array.isArray(x) ? x : [x]) p.append(k, item === null || item === undefined ? "" : typeof item === "object" ? JSON.stringify(item) : String(item));
  return p.toString();
}

/** .env files: KEY=value, export, quotes, # comments. Variable references like ${X} are left as text. */
export function parseEnv(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!.trim();
    if (!l || l.startsWith("#")) continue;
    const m = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/.exec(l);
    if (!m) throw new Error(`Line ${i + 1} isn't KEY=value.`);
    let v = m[2]!;
    if (v.startsWith('"')) {
      while (!/(^|[^\\])"\s*(#.*)?$/.test(v.slice(1)) && i + 1 < lines.length) v += "\n" + lines[++i];
      v = v.replace(/"\s*(#.*)?$/, "").slice(1).replace(/\\n/g, "\n").replace(/\\"/g, '"');
    } else if (v.startsWith("'")) v = v.replace(/'\s*(#.*)?$/, "").slice(1);
    else v = v.replace(/\s+#.*$/, "").trim();
    out[m[1]!] = v;
  }
  return out;
}

export function toEnv(v: unknown): string {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error("Give a flat JSON object.");
  return Object.entries(v).map(([k, x]) => { const s = typeof x === "object" && x !== null ? JSON.stringify(x) : String(x ?? ""); return `${k.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}=${/^[A-Za-z0-9_./:@-]*$/.test(s) ? s : JSON.stringify(s)}`; }).join("\n") + "\n";
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function ulid(now = Date.now(), rand: Uint8Array = crypto.getRandomValues(new Uint8Array(10))): string {
  let t = "", n = now;
  for (let i = 0; i < 10; i++) { t = CROCKFORD[n % 32] + t; n = Math.floor(n / 32); }
  let bits = 0, val = 0, r = "";
  for (const b of rand) { val = (val << 8) | b; bits += 8; while (bits >= 5) { r += CROCKFORD[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  return t + r.slice(0, 16);
}

export function ulidTime(id: string): Date {
  const s = id.trim().toUpperCase();
  if (!/^[0-9A-HJKMNP-TV-Z]{26}$/.test(s)) throw new Error("A ULID has 26 characters (Crockford Base32).");
  return new Date([...s.slice(0, 10)].reduce((a, c) => a * 32 + CROCKFORD.indexOf(c), 0));
}

export function nanoid(size = 21, alphabet = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict"): string {
  const a = [...new Set(alphabet)];
  if (a.length < 2) throw new Error("The alphabet needs at least 2 different characters.");
  const mask = (2 << Math.log2(a.length - 1)) - 1;
  let out = "";
  while (out.length < size) { const b = crypto.getRandomValues(new Uint8Array(size * 2)); for (const x of b) { const i = x & mask; if (i < a.length) out += a[i]; if (out.length === size) break; } }
  return out;
}

export type StringLang = "js" | "java" | "csharp" | "python" | "sql" | "shell" | "regex" | "csv";

export function escapeString(text: string, lang: StringLang): string {
  const c = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t");
  switch (lang) {
    case "js": return `"${c(text).replace(/"/g, '\\"')}"`;
    case "java": case "csharp": return `"${c(text).replace(/"/g, '\\"')}"`;
    case "python": return `'${c(text).replace(/'/g, "\\'")}'`;
    case "sql": return `'${text.replace(/'/g, "''")}'`;
    case "shell": return `'${text.replace(/'/g, "'\\''")}'`;
    case "regex": return text.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    case "csv": return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }
}

export function charCodes(text: string, base: 10 | 16 | 2): string {
  return [...text].map((c) => { const s = c.codePointAt(0)!.toString(base); return base === 16 ? s.toUpperCase().padStart(4, "0") : base === 2 ? s.padStart(8, "0") : s; }).join(" ");
}

export function fromCharCodes(codes: string): string {
  const parts = codes.trim().split(/[\s,]+/).filter(Boolean);
  return String.fromCodePoint(...parts.map((p) => { const v = /^(0x|U\+)/i.test(p) ? parseInt(p.replace(/^(0x|U\+)/i, ""), 16) : /^[01]{8,}$/.test(p) ? parseInt(p, 2) : Number(p); if (!Number.isInteger(v) || v < 0 || v > 0x10ffff) throw new Error(`"${p}" isn't a character code.`); return v; }));
}

// ---------------------------------------------------------------- Text

export const removeAccents = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/Æ/g, "AE").replace(/ø/g, "o").replace(/Ø/g, "O").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/ł/g, "l").replace(/Ł/g, "L").normalize("NFC");

export function removePunctuation(t: string, keepApostrophes = true): string {
  return t.replace(keepApostrophes ? /(?!['’](?=\p{L}))\p{P}/gu : /\p{P}/gu, "").replace(/[ \t]{2,}/g, " ");
}

export function filterLines(text: string, pattern: string, o: { keep?: boolean; regex?: boolean; caseSensitive?: boolean } = {}): { text: string; matched: number } {
  let test: (l: string) => boolean;
  if (o.regex) { let re: RegExp; try { re = new RegExp(pattern, o.caseSensitive ? "u" : "iu"); } catch (e) { throw new Error(`That regular expression is invalid: ${(e as Error).message}`); } test = (l) => re.test(l); }
  else { const p = o.caseSensitive ? pattern : pattern.toLowerCase(); test = (l) => (o.caseSensitive ? l : l.toLowerCase()).includes(p); }
  const lines = text.split(/\r?\n/);
  const hit = lines.filter(test);
  return { text: (o.keep === false ? lines.filter((l) => !test(l)) : hit).join("\n"), matched: hit.length };
}

const NATO: Record<string, string> = { A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Echo", F: "Foxtrot", G: "Golf", H: "Hotel", I: "India", J: "Juliett", K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar", P: "Papa", Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey", X: "X-ray", Y: "Yankee", Z: "Zulu", "0": "Zero", "1": "One", "2": "Two", "3": "Three", "4": "Four", "5": "Five", "6": "Six", "7": "Seven", "8": "Eight", "9": "Niner", "-": "Dash", ".": "Dot", "@": "At", "/": "Slash" };

export const natoSpell = (t: string) => t.split(/\s+/).filter(Boolean).map((word) => {
  if (/[^\p{Script=Latin}\p{M}\d@./-]/u.test(word)) return word;
  return [...removeAccents(word).toUpperCase()].map((c) => NATO[c] ?? c).join(" ");
}).join("\n");

export function smartQuotes(t: string, toSmart: boolean): string {
  if (!toSmart) return t.replace(/[‘’‚‛]/g, "'").replace(/[“”„‟]/g, '"').replace(/…/g, "...").replace(/[–—]/g, "-");
  return t
    .replace(/(^|[\s([{<—–-])"/g, "$1“").replace(/"/g, "”")
    .replace(/(\p{L})'(\p{L})/gu, "$1’$2")
    .replace(/(^|[\s([{<—–-])'/g, "$1‘").replace(/'/g, "’")
    .replace(/\.\.\./g, "…").replace(/ -- /g, " — ");
}

// Match individual invisible code points, not grapheme sequences.
const INVISIBLE = /\u00ad|\u034f|\u061c|[\u115f-\u1160]|[\u17b4-\u17b5]|[\u180b-\u180e]|[\u200b-\u200f]|[\u202a-\u202e]|[\u2060-\u2064]|[\u2066-\u206f]|\u3164|[\ufe00-\ufe0f]|\ufeff|\uffa0/g;

export function removeInvisible(t: string, keepJoiners = true): { text: string; removed: number; nbsp: number } {
  let removed = 0;
  const text = t.replace(INVISIBLE, (c) => { if (keepJoiners && (c === "‍" || c === "‌" || (c >= "︀" && c <= "️"))) return c; removed++; return ""; });
  const nbsp = (text.match(/[\u00a0\u202f\u2007]/g) ?? []).length;
  return { text: text.replace(/[\u00a0\u202f\u2007]/g, " "), removed, nbsp };
}

const syllables = (w: string) => {
  const s = w.toLowerCase().replace(/[^a-z]/g, "");
  if (!s) return 0;
  if (s.length <= 3) return 1;
  const t = s.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  return Math.max(1, (t.match(/[aeiouy]{1,2}/g) ?? []).length);
};

export function readability(text: string): { words: number; sentences: number; syllables: number; ease: number; grade: number; level: string } {
  const words = text.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
  if (words.length < 5) throw new Error("Type at least a few sentences of English text.");
  // Count a final sentence without punctuation and ignore standalone punctuation.
  const sentences = Math.max(1, text.split(/[.!?]+["”’')\]]*(?:\s+|$)/).filter(part => /[a-z]/i.test(part)).length);
  const syl = (words as string[]).reduce((a: number, w: string) => a + syllables(w), 0);
  const wps = words.length / sentences, spw = syl / words.length;
  const ease = Math.round((206.835 - 1.015 * wps - 84.6 * spw) * 10) / 10;
  const grade = Math.round((0.39 * wps + 11.8 * spw - 15.59) * 10) / 10;
  const level = ease >= 90 ? "Very easy" : ease >= 80 ? "Easy" : ease >= 70 ? "Fairly easy" : ease >= 60 ? "Plain English" : ease >= 50 ? "Fairly difficult" : ease >= 30 ? "Difficult" : "Very difficult";
  return { words: words.length, sentences, syllables: syl, ease, grade, level };
}

export type ListOp = "both" | "only-a" | "only-b" | "union" | "either-not-both";

export function compareLists(a: string, b: string, op: ListOp, caseSensitive = false): string[] {
  const items = (t: string) => [...new Map(t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => [caseSensitive ? l : l.toLowerCase(), l])).entries()];
  const A = items(a), B = items(b);
  const ka = new Set(A.map(([k]) => k)), kb = new Set(B.map(([k]) => k));
  switch (op) {
    case "both": return A.filter(([k]) => kb.has(k)).map(([, v]) => v);
    case "only-a": return A.filter(([k]) => !kb.has(k)).map(([, v]) => v);
    case "only-b": return B.filter(([k]) => !ka.has(k)).map(([, v]) => v);
    case "union": return [...A, ...B.filter(([k]) => !ka.has(k))].map(([, v]) => v);
    case "either-not-both": return [...A.filter(([k]) => !kb.has(k)), ...B.filter(([k]) => !ka.has(k))].map(([, v]) => v);
  }
}

// ---------------------------------------------------------------- Security and ID checks (format only)

export async function totp(secret: string, o: { digits?: number; period?: number; algorithm?: "SHA-1" | "SHA-256" | "SHA-512"; time?: number } = {}): Promise<{ code: string; remaining: number; next: string }> {
  const key = base32Decode(secret.replace(/^otpauth:.*secret=([^&]+).*$/i, "$1").replace(/-/g, ""));
  if (key.length < 10) throw new Error("This secret is too short. Paste the setup key (Base32) shown under the QR code.");
  const digits = o.digits ?? 6, period = o.period ?? 30, now = (o.time ?? Date.now()) / 1000;
  const at = async (counter: number) => {
    const msg = new Uint8Array(8);
    let c = counter;
    for (let i = 7; i >= 0; i--) { msg[i] = c % 256; c = Math.floor(c / 256); }
    const k = await crypto.subtle.importKey("raw", key as BufferSource, { name: "HMAC", hash: o.algorithm ?? "SHA-1" }, false, ["sign"]);
    const h = new Uint8Array(await crypto.subtle.sign("HMAC", k, msg));
    const off = h[h.length - 1]! & 15;
    const bin = ((h[off]! & 0x7f) << 24) | (h[off + 1]! << 16) | (h[off + 2]! << 8) | h[off + 3]!;
    return String(bin % 10 ** digits).padStart(digits, "0");
  };
  const counter = Math.floor(now / period);
  return { code: await at(counter), remaining: Math.ceil(period - (now % period)), next: await at(counter + 1) };
}

export function luhnValid(digits: string): boolean {
  let sum = 0;
  [...digits].reverse().forEach((c, i) => { let d = Number(c); if (i % 2) { d *= 2; if (d > 9) d -= 9; } sum += d; });
  return digits.length > 1 && sum % 10 === 0;
}

const PAN_HOLDER: Record<string, string> = { P: "Individual", C: "Company", H: "Hindu Undivided Family", F: "Firm or LLP", A: "Association of Persons", T: "Trust", B: "Body of Individuals", L: "Local authority", J: "Artificial juridical person", G: "Government" };

export function validatePan(input: string): { valid: boolean; holder?: string; reason?: string } {
  const s = input.trim().toUpperCase();
  if (!/^[A-Z]{5}\d{4}[A-Z]$/.test(s)) return { valid: false, reason: "A PAN has 10 characters: 5 letters, 4 digits and a letter, such as ABCPE1234F." };
  const holder = PAN_HOLDER[s[3]!];
  return holder ? { valid: true, holder } : { valid: false, reason: `The 4th letter (${s[3]}) isn't a holder type used on PANs.` };
}

const VD = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]];
const VP = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]];

export const verhoeffValid = (digits: string) => [...digits].reverse().reduce((c, d, i) => VD[c]![VP[i % 8]![Number(d)]!]!, 0) === 0;

export function validateAadhaar(input: string): { valid: boolean; masked: string; reason?: string } {
  const d = input.replace(/[\s-]/g, "");
  const masked = /^\d{12}$/.test(d) ? `XXXX XXXX ${d.slice(-4)}` : "";
  if (!/^\d{12}$/.test(d)) return { valid: false, masked, reason: "An Aadhaar number has 12 digits." };
  if (/^[01]/.test(d)) return { valid: false, masked, reason: "Aadhaar numbers don't start with 0 or 1." };
  return verhoeffValid(d) ? { valid: true, masked } : { valid: false, masked, reason: "The check digit doesn't match: there is a typing mistake." };
}

export function validateSin(input: string): { valid: boolean; kind?: string; reason?: string } {
  const d = input.replace(/[\s-]/g, "");
  if (!/^\d{9}$/.test(d)) return { valid: false, reason: "A SIN has 9 digits." };
  if (d[0] === "0" || d[0] === "8") return { valid: false, reason: `SINs aren't issued starting with ${d[0]}.` };
  if (!luhnValid(d)) return { valid: false, reason: "The check digit doesn't match: there is a typing mistake." };
  const kind = d[0] === "9" ? "Temporary resident (starts with 9; tied to a permit's expiry)" : "Citizen or permanent resident";
  return { valid: true, kind };
}

export const defang = (t: string) => t.replace(/\bhttp(s?):\/\//gi, "hxxp$1[://]").replace(/\bftp:\/\//gi, "fxp[://]").replace(/(\w)\.(?=\w)/g, "$1[.]").replace(/\[@\]|@/g, "[@]");
export const refang = (t: string) => t.replace(/hxxp(s?)(\[:\/\/\]|:\/\/|\[:\]\/\/)/gi, "http$1://").replace(/fxp\[:\/\/\]/gi, "ftp://").replace(/\[\.\]|\(\.\)|\{\.\}|\[dot\]/gi, ".").replace(/\[@\]|\[at\]/gi, "@").replace(/\[:\/\/\]/g, "://");

export function identifyHash(input: string): { length: number; candidates: string[] } {
  const h = input.trim();
  if (/^\$2[abxy]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(h)) return { length: h.length, candidates: ["bcrypt"] };
  if (/^\$argon2(id|i|d)\$/.test(h)) return { length: h.length, candidates: ["Argon2"] };
  if (/^\$6\$/.test(h)) return { length: h.length, candidates: ["SHA-512 crypt (Linux /etc/shadow)"] };
  if (/^\$5\$/.test(h)) return { length: h.length, candidates: ["SHA-256 crypt"] };
  if (/^\$1\$/.test(h)) return { length: h.length, candidates: ["MD5 crypt"] };
  if (/^pbkdf2_sha256\$/.test(h)) return { length: h.length, candidates: ["PBKDF2-SHA256 (Django)"] };
  if (/^[0-9a-f]+$/i.test(h)) {
    const map: Record<number, string[]> = { 8: ["CRC-32", "Adler-32"], 32: ["MD5", "MD4", "NTLM"], 40: ["SHA-1", "RIPEMD-160"], 56: ["SHA-224", "SHA3-224"], 64: ["SHA-256", "SHA3-256", "BLAKE2s-256"], 96: ["SHA-384", "SHA3-384"], 128: ["SHA-512", "SHA3-512", "BLAKE2b-512", "Whirlpool"] };
    return { length: h.length, candidates: map[h.length] ?? [] };
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(h) && (!h.includes("=") || h.length % 4 === 0) && h.replace(/=+$/, "").length % 4 !== 1) { const bytes = Math.floor((h.replace(/=+$/, "").length * 3) / 4); const map: Record<number, string[]> = { 16: ["MD5 (Base64)"], 20: ["SHA-1 (Base64)"], 32: ["SHA-256 (Base64)"], 48: ["SHA-384 (Base64)"], 64: ["SHA-512 (Base64)"] }; return { length: h.length, candidates: map[bytes] ?? [] }; }
  return { length: h.length, candidates: [] };
}

// X.509 certificates (DER inside PEM), read only.
interface Der { tag: number; start: number; len: number; hdr: number; bytes: Uint8Array }

function der(b: Uint8Array, p: number): Der {
  if (p + 2 > b.length) throw new Error("The certificate is cut short.");
  const tag = b[p]!; let len = b[p + 1]!, hdr = 2;
  if (len & 0x80) { const n = len & 0x7f; if (p + 2 + n > b.length) throw new Error("The certificate is cut short."); if (n < 1 || n > 4) throw new Error("Unsupported length in the certificate."); len = 0; for (let i = 0; i < n; i++) len = len * 256 + b[p + 2 + i]!; hdr += n; }
  if (p + hdr + len > b.length) throw new Error("The certificate is cut short.");
  return { tag, start: p, len, hdr, bytes: b.subarray(p + hdr, p + hdr + len) };
}

const kids = (d: Der): Der[] => { const out: Der[] = []; let p = 0; while (p < d.bytes.length) { const c = der(d.bytes, p); out.push(c); p += c.hdr + c.len; } return out; };

function oid(b: Uint8Array): string {
  const parts = [Math.floor(b[0]! / 40), b[0]! % 40];
  let v = 0;
  for (const x of b.subarray(1)) { v = v * 128 + (x & 0x7f); if (!(x & 0x80)) { parts.push(v); v = 0; } }
  return parts.join(".");
}

const OIDS: Record<string, string> = { "2.5.4.3": "CN", "2.5.4.6": "C", "2.5.4.7": "L", "2.5.4.8": "ST", "2.5.4.10": "O", "2.5.4.11": "OU", "1.2.840.113549.1.9.1": "E", "1.2.840.113549.1.1.1": "RSA", "1.2.840.10045.2.1": "EC", "1.3.101.112": "Ed25519", "1.2.840.113549.1.1.11": "SHA-256 with RSA", "1.2.840.113549.1.1.12": "SHA-384 with RSA", "1.2.840.113549.1.1.13": "SHA-512 with RSA", "1.2.840.113549.1.1.5": "SHA-1 with RSA (weak)", "1.2.840.10045.4.3.2": "ECDSA with SHA-256", "1.2.840.10045.4.3.3": "ECDSA with SHA-384", "1.2.840.10045.3.1.7": "P-256", "1.3.132.0.34": "P-384", "1.3.132.0.35": "P-521" };

const str = (d: Der) => (d.tag === 0x1e ? String.fromCharCode(...Array.from({ length: d.len / 2 }, (_, i) => (d.bytes[2 * i]! << 8) | d.bytes[2 * i + 1]!)) : new TextDecoder().decode(d.bytes));
const name = (d: Der) => kids(d).map((set) => kids(set).map((atv) => { const [o, v] = kids(atv); return `${OIDS[oid(o!.bytes)] ?? oid(o!.bytes)}=${str(v!)}`; }).join("+")).join(", ");

function time(d: Der): Date {
  const s = new TextDecoder().decode(d.bytes);
  const m = d.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s) : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z$/.exec(s);
  if (!m) throw new Error(`Unreadable date "${s}" in the certificate.`);
  const y = d.tag === 0x17 ? (Number(m[1]) < 50 ? 2000 : 1900) + Number(m[1]) : Number(m[1]);
  return new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] ?? 0)));
}

export interface CertInfo { subject: string; issuer: string; serial: string; notBefore: Date; notAfter: Date; key: string; signature: string; altNames: string[]; isCa: boolean; issuerMatchesSubject: boolean; sha256: string; sha1: string }

export function pemBlocks(text: string): Uint8Array[] {
  const blocks = [...text.matchAll(/-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g)].map((m) => m[1]!.replace(/\s+/g, ""));
  if (!blocks.length) throw new Error("Not a valid PEM certificate: no certificate block was found. Paste a certificate in PEM form (-----BEGIN CERTIFICATE----- … -----END CERTIFICATE-----). Private keys aren't needed and shouldn't be pasted.");
  return blocks.map((b) => { try { return Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); } catch { throw new Error("The certificate's Base64 is damaged."); } });
}

export async function readCertificate(bytes: Uint8Array): Promise<CertInfo> {
  const cert = der(bytes, 0);
  if (cert.tag !== 0x30 || cert.hdr + cert.len !== bytes.length) throw new Error("Expected a single DER certificate in each PEM block.");
  const parts = kids(cert);
  const [tbs, sigAlg, signature] = parts;
  if (parts.length !== 3 || tbs?.tag !== 0x30 || sigAlg?.tag !== 0x30 || signature?.tag !== 3 || signature.len < 2) throw new Error("This isn't an X.509 certificate.");
  let f = kids(tbs);
  if (f[0]?.tag === 0xa0) f = f.slice(1);
  const [serial, , issuer, validity, subject, spki] = f;
  if (serial?.tag !== 2 || [issuer, validity, subject, spki].some(d => d?.tag !== 0x30)) throw new Error("Missing certificate fields.");
  const [nb, na] = kids(validity!);
  if (!nb || !na) throw new Error("Missing certificate validity dates.");
  const keyAlg = kids(kids(spki!)[0]!);
  const algName = OIDS[oid(keyAlg[0]!.bytes)] ?? oid(keyAlg[0]!.bytes);
  let key = algName;
  if (algName === "RSA") { const bits = kids(der(kids(spki!)[1]!.bytes.subarray(1), 0))[0]!; const mod = bits.bytes[0] === 0 ? bits.bytes.length - 1 : bits.bytes.length; key = `RSA ${mod * 8} bits`; }
  else if (algName === "EC" && keyAlg[1]) key = `EC ${OIDS[oid(keyAlg[1].bytes)] ?? oid(keyAlg[1].bytes)}`;
  const altNames: string[] = []; let isCa = false;
  const extWrap = f.find((x) => x.tag === 0xa3);
  if (extWrap) for (const ext of kids(kids(extWrap)[0]!)) {
    const e = kids(ext); const id = oid(e[0]!.bytes); const val = e[e.length - 1]!;
    if (id === "2.5.29.17") for (const g of kids(der(val.bytes, 0))) { if (g.tag === 0x82) altNames.push(new TextDecoder().decode(g.bytes)); else if (g.tag === 0x87) altNames.push(g.bytes.length === 4 ? Array.from(g.bytes).join(".") : "IPv6 address"); else if (g.tag === 0x81) altNames.push(new TextDecoder().decode(g.bytes)); }
    if (id === "2.5.29.19") { const bc = kids(der(val.bytes, 0)); isCa = bc[0]?.tag === 0x01 && bc[0].bytes[0] !== 0; }
  }
  const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0").toUpperCase()).join(":");
  const iss = name(issuer!), sub = name(subject!);
  return {
    subject: sub, issuer: iss, serial: Array.from(serial!.bytes, (x) => x.toString(16).padStart(2, "0")).join(":").replace(/^00:/, "").toUpperCase(),
    notBefore: time(nb!), notAfter: time(na!), key, signature: OIDS[oid(kids(sigAlg)[0]!.bytes)] ?? oid(kids(sigAlg)[0]!.bytes),
    altNames, isCa, issuerMatchesSubject: iss === sub,
    sha256: hex(await crypto.subtle.digest("SHA-256", bytes as BufferSource)), sha1: hex(await crypto.subtle.digest("SHA-1", bytes as BufferSource)),
  };
}

// ---------------------------------------------------------------- Calculators

const bgcd = (a: bigint, b: bigint): bigint => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };

export function gcdLcm(text: string): { numbers: bigint[]; gcd: bigint; lcm: bigint } {
  const list = text.trim();
  if (!/^\d+(?:(?:\s*[,;]\s*|\s+)\d+)+$/.test(list)) throw new Error("Enter at least two positive whole numbers separated by commas or spaces. Check every value.");
  const tokens = list.split(/[\s,;]+/);
  if (tokens.length > 1000 || tokens.some(n => n.length > 1000) || list.length > 20000) throw new Error("Use up to 1,000 numbers of up to 1,000 digits each and 20,000 characters in total.");
  const numbers = tokens.map(BigInt);
  if (numbers.some(n => n === 0n)) throw new Error("Enter positive whole numbers greater than zero.");
  const g = numbers.reduce(bgcd);
  const l = numbers.reduce((a, b) => { const x = (a * b) / bgcd(a, b); return x < 0n ? -x : x; });
  return { numbers, gcd: g, lcm: l };
}

export function factorize(input: string): { n: bigint; prime: boolean; factors: [bigint, number][]; divisors?: number } {
  const t = input.trim().replace(/[,_\s]/g, "");
  if (!/^\d+$/.test(t)) throw new Error("Type a whole number above 1.");
  const n = BigInt(t);
  if (n < 2n) throw new Error("Type a whole number above 1.");
  if (n > 10n ** 15n) throw new Error("Numbers up to 1,000,000,000,000,000 can be factorised here.");
  const f: [bigint, number][] = [];
  let m = n;
  for (const p of [2n, 3n]) { let c = 0; while (m % p === 0n) { m /= p; c++; } if (c) f.push([p, c]); }
  for (let p = 5n; p * p <= m; p += 6n) for (const q of [p, p + 2n]) { let c = 0; while (m % q === 0n) { m /= q; c++; } if (c) f.push([q, c]); }
  if (m > 1n) f.push([m, 1]);
  return { n, prime: f.length === 1 && f[0]![1] === 1, factors: f, divisors: f.reduce((a, [, e]) => a * (e + 1), 1) };
}

export interface Frac { n: bigint; d: bigint }
const norm = (n: bigint, d: bigint): Frac => { if (d === 0n) throw new Error("Division by zero."); if (d < 0n) { n = -n; d = -d; } const g = bgcd(n, d) || 1n; return { n: n / g, d: d / g }; };

/** Evaluates + − × ÷ and brackets over fractions (3/4), mixed numbers (1 1/2) and decimals (0.25), exactly. */
export function fractionCalc(expr: string): Frac {
  const src = expr.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  const toks = src.match(/\d+\s+\d+\s*\/\s*\d+|\d+\/\d+|\d+\.\d+|\d+|[-+*/()]/g) ?? [];
  if (toks.join("").replace(/\s/g, "") !== src.replace(/\s/g, "")) throw new Error("Use numbers, fractions like 3/4 or 1 1/2, and + − × ÷ ( ).");
  let i = 0;
  const lit = (t: string): Frac => {
    const mixed = /^(\d+)\s+(\d+)\s*\/\s*(\d+)$/.exec(t);
    if (mixed) return norm(BigInt(mixed[1]!) * BigInt(mixed[3]!) + BigInt(mixed[2]!), BigInt(mixed[3]!));
    if (t.includes("/")) { const [n, d] = t.split("/"); return norm(BigInt(n!), BigInt(d!)); }
    if (t.includes(".")) { const [a, b] = t.split("."); return norm(BigInt(a! + b!), 10n ** BigInt(b!.length)); }
    return { n: BigInt(t), d: 1n };
  };
  const factor = (): Frac => {
    const t = toks[i++];
    if (t === "-") { const f = factor(); return { n: -f.n, d: f.d }; }
    if (t === "+") return factor();
    if (t === "(") { const v = sum(); if (toks[i++] !== ")") throw new Error("A bracket is never closed."); return v; }
    if (t === undefined || !/\d/.test(t)) throw new Error("The expression is incomplete.");
    return lit(t);
  };
  const term = (): Frac => { let v = factor(); while (toks[i] === "*" || toks[i] === "/") { const op = toks[i++]; const r = factor(); v = op === "*" ? norm(v.n * r.n, v.d * r.d) : norm(v.n * r.d, v.d * r.n); } return v; };
  const sum = (): Frac => { let v = term(); while (toks[i] === "+" || toks[i] === "-") { const op = toks[i++]; const r = term(); v = norm(op === "+" ? v.n * r.d + r.n * v.d : v.n * r.d - r.n * v.d, v.d * r.d); } return v; };
  if (!toks.length) throw new Error("Type a calculation, such as 1/2 + 3/4.");
  const v = sum();
  if (i < toks.length) throw new Error(`Unexpected "${toks[i]}".`);
  return v;
}

export function fracText(f: Frac): { fraction: string; mixed: string; decimal: string } {
  const fraction = f.d === 1n ? String(f.n) : `${f.n}/${f.d}`;
  const neg = f.n < 0n, an = neg ? -f.n : f.n;
  const whole = an / f.d, rem = an % f.d;
  const mixed = f.d === 1n || whole === 0n ? fraction : `${neg ? "-" : ""}${whole} ${rem}/${f.d}`;
  return { fraction, mixed, decimal: String(Number(f.n) / Number(f.d)) };
}

/** Keep each operand separate so a decimal such as 4.5 cannot be parsed as part of "3/4.5". */
export function solveRatio(a: string, b: string, c: string) {
  const read = (value: string, field: string) => {
    const token = value.trim().replace("−", "-");
    if (token.length > 48 || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+|(?:\d+\s+)?\d+\s*\/\s*\d+)$/.test(token)) {
      throw new Error(field + " must be a number or fraction such as 4.5, 3/4 or 1 1/2.");
    }
    const f = fractionCalc(token.replace(/^([+-]?)\./, (_, sign: string) => sign + "0.").replace(/\.$/, ""));
    if (f.n > 1_000_000_000_000n * f.d || f.n < -1_000_000_000_000n * f.d) {
      throw new Error(field + " must be between −1 trillion and 1 trillion.");
    }
    return f;
  };
  const first = read(a, "A"), second = read(b, "B"), third = read(c, "C");
  if (!first.n || !second.n) throw new Error("A and B must both be nonzero.");
  const ratio = norm(first.n * second.d, first.d * second.n);
  const answer = norm(third.n * ratio.d, third.d * ratio.n);
  return {
    simplified: String(ratio.n) + " : " + ratio.d,
    answer: answer.d === 1n ? String(answer.n) : String(Number((Number(answer.n) / Number(answer.d)).toPrecision(12))),
  };
}

export function bmr(o: { sex: "male" | "female"; age: number; weightKg: number; heightCm: number; activity: number }): { bmr: number; maintenance: number } {
  if (!Number.isInteger(o.age) || o.age < 18 || o.age > 100) throw new Error("Enter an age from 18 to 100 in whole years.");
  const b = 10 * o.weightKg + 6.25 * o.heightCm - 5 * o.age + (o.sex === "male" ? 5 : -161);
  return { bmr: Math.round(b), maintenance: Math.round(b * o.activity) };
}

export function parseDuration(s: string): number {
  const t = s.trim();
  let m: RegExpExecArray | null;
  if ((m = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(t))) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0);
  if ((m = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in(?:utes?)?)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec(?:onds?)?)?)?$/i.exec(t)) && t) return Math.round(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
  throw new Error(`"${t}" isn't a duration. Use 1:30, 1:30:15 or 1h 30m.`);
}

export function sumDurations(text: string): number {
  const joined = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => (/^[+-]/.test(l) ? l : "+" + l)).join(" ");
  const src = /^[+-]/.test(joined) ? joined : "+" + joined;
  let total = 0, seen = "";
  for (const m of src.matchAll(/([+-])\s*([^+-]+)/g)) { total += (m[1] === "-" ? -1 : 1) * parseDuration(m[2]!); seen += m[0]; }
  if (!seen.trim()) throw new Error("Type one or more durations, such as 1:30 + 2:45.");
  return total;
}

export const formatDuration = (sec: number) => { const neg = sec < 0, a = Math.abs(sec); return `${neg ? "-" : ""}${Math.floor(a / 3600)}:${String(Math.floor((a % 3600) / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`; };

/** Number shown several ways: grouped (international and Indian), scientific, engineering, rounded to significant figures. */
export function numberFormats(input: string, sig = 3): [string, string][] {
  const v = parseLocaleNumber(input, "en");
  if (v === null) throw new Error("Type a number, such as 1234567.891 or 6.02e23.");
  const exp = v === 0 ? 0 : Math.floor(Math.log10(Math.abs(v)));
  const eng = Math.floor(exp / 3) * 3;
  const fix = (x: number) => String(Number(x.toPrecision(12)));
  const grouped = (locale: string) => new Intl.NumberFormat(locale, { maximumSignificantDigits: 21, useGrouping: true }).format(v);
  return [
    ["International grouping", grouped("en-US")],
    ["Indian grouping (lakh, crore)", grouped("en-IN")],
    ["European style", grouped("de-DE")],
    ["Scientific notation", v.toExponential().replace(/e\+?/, " × 10^")],
    ["Engineering notation", `${fix(v / 10 ** eng)} × 10^${eng}`],
    [`Rounded to ${sig} significant figures`, v.toLocaleString("en-US", { maximumSignificantDigits: sig })],
    ["Compact", Math.abs(v) < 1000 ? grouped("en-US") : new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(v)],
  ];
}
