/** CSV (RFC 4180) reading and writing, and conversions to JSON, Markdown and HTML tables. */

export type Delimiter = "," | ";" | "\t" | "|";

/** Picks the delimiter that splits the first lines into the most consistent number of columns. */
export function detectDelimiter(text: string): Delimiter {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 10);
  let best: Delimiter = ",", score = -1;
  for (const d of [",", ";", "\t", "|"] as Delimiter[]) {
    const counts = sample.map((l) => { try { return parseCsv(l, d)[0]?.length ?? 0; } catch { return -1; } }).filter((c) => c >= 0);
    const cols = counts[0] ?? 0;
    if (cols < 2) continue;
    const s = counts.filter((c) => c === cols).length * 10 + cols;
    if (s > score) { score = s; best = d; }
  }
  return best;
}

/** Parses CSV into rows of fields: quoted fields may contain the delimiter, quotes ("") and line breaks. */
export function parseCsv(text: string, delimiter: Delimiter = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", i = 0, quoted = false;
  const s = text.replace(/^\uFEFF/, "");
  while (i < s.length) {
    const c = s[i]!;
    if (quoted) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === "") { quoted = true; i++; continue; }
    if (c === delimiter) { row.push(field); field = ""; i++; continue; }
    if (c === "\r" || c === "\n") {
      row.push(field); rows.push(row); row = []; field = "";
      i += c === "\r" && s[i + 1] === "\n" ? 2 : 1;
      continue;
    }
    field += c; i++;
  }
  if (quoted) throw new Error("A quoted field is never closed: check for a missing \" .");
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => !(r.length === 1 && r[0] === ""));
}

const FORMULA = /^[=+\-@\t\r]/;

const PLAIN_NUMBER = /^[+-]?(\d+([.,]\d+)*|\.\d+)([eE][+-]?\d+)?%?$/;

/**
 * Writes one field, quoting when needed. With `safe`, text that a spreadsheet would run as a formula
 * (starting = + - @, tab or return) gets a leading '. Plain numbers such as -12.5 are left alone.
 */
export function csvField(v: unknown, delimiter: Delimiter = ",", safe = false): string {
  let s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  if (safe && typeof v === "string" && FORMULA.test(s) && !PLAIN_NUMBER.test(s)) s = "'" + s;
  return s.includes(delimiter) || /["\r\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const writeCsv = (rows: unknown[][], delimiter: Delimiter = ",", safe = false) => rows.map((r) => r.map((v) => csvField(v, delimiter, safe)).join(delimiter)).join("\r\n") + "\r\n";

function typed(s: string): unknown {
  if (s === "") return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s) && Math.abs(Number(s)) < Number.MAX_SAFE_INTEGER) return Number(s);
  if (s === "true" || s === "false") return s === "true";
  return s;
}

export interface CsvToJsonOptions { delimiter?: Delimiter | "auto"; header?: boolean; types?: boolean }

export function csvToJson(text: string, o: CsvToJsonOptions = {}): unknown[] {
  const d = !o.delimiter || o.delimiter === "auto" ? detectDelimiter(text) : o.delimiter;
  const rows = parseCsv(text, d);
  const conv = (s: string) => (o.types ? typed(s) : s);
  if (o.header === false) return rows.map((r) => r.map(conv));
  const [head, ...body] = rows;
  if (!head) return [];
  const names = head.map((h, i) => h.trim() || `column${i + 1}`);
  const seen = new Map<string, number>();
  const keys = names.map((n) => { const c = seen.get(n) ?? 0; seen.set(n, c + 1); return c ? `${n}_${c + 1}` : n; });
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, conv(r[i] ?? "")])));
}

function flatten(v: unknown, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (v && typeof v === "object" && !Array.isArray(v)) {
    for (const [k, x] of Object.entries(v)) flatten(x, prefix ? `${prefix}.${k}` : k, out);
    if (!Object.keys(v).length && prefix) out[prefix] = "";
  } else out[prefix || "value"] = v;
  return out;
}

/** JSON (an array of objects, or one object) to CSV. Nested objects become dotted column names; arrays are written as JSON. */
export function jsonToCsv(value: unknown, delimiter: Delimiter = ",", safe = true): string {
  const items = Array.isArray(value) ? value : [value];
  if (!items.length) throw new Error("The JSON array is empty.");
  const flat = items.map((x) => flatten(x));
  const cols = [...new Set(flat.flatMap((r) => Object.keys(r)))];
  return writeCsv([cols, ...flat.map((r) => cols.map((c) => r[c]))], delimiter, safe);
}

export function convertDelimiter(text: string, from: Delimiter | "auto", to: Delimiter, safe = true): string {
  const rows = parseCsv(text, from === "auto" ? detectDelimiter(text) : from);
  return writeCsv(rows, to, safe);
}

const mdCell = (s: string) => s.replace(/\|/g, "\\|").replace(/\r?\n/g, "<br>");
const htmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function csvToMarkdown(text: string, delimiter: Delimiter | "auto" = "auto", align: "left" | "center" | "right" = "left"): string {
  const rows = parseCsv(text, delimiter === "auto" ? detectDelimiter(text) : delimiter);
  if (!rows.length) throw new Error("There are no rows.");
  const width = Math.max(...rows.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: width }, (_, i) => mdCell(r[i] ?? ""));
  const sep = align === "center" ? ":---:" : align === "right" ? "---:" : "---";
  return [`| ${pad(rows[0]!).join(" | ")} |`, `| ${Array(width).fill(sep).join(" | ")} |`, ...rows.slice(1).map((r) => `| ${pad(r).join(" | ")} |`)].join("\n") + "\n";
}

export function csvToHtml(text: string, delimiter: Delimiter | "auto" = "auto", header = true): string {
  const rows = parseCsv(text, delimiter === "auto" ? detectDelimiter(text) : delimiter);
  if (!rows.length) throw new Error("There are no rows.");
  const cells = (r: string[], tag: string) => r.map((c) => `<${tag}>${htmlEsc(c)}</${tag}>`).join("");
  const head = header ? `  <thead>\n    <tr>${cells(rows[0]!, "th")}</tr>\n  </thead>\n` : "";
  const body = (header ? rows.slice(1) : rows).map((r) => `    <tr>${cells(r, "td")}</tr>`).join("\n");
  return `<table>\n${head}  <tbody>\n${body}\n  </tbody>\n</table>\n`;
}
