import { detectDelimiter, flattenFields, parseCsv, writeCsv, type Delimiter } from "@platform/dev-tools/engine";

export type CellValue = string | number | boolean | Date | null;
export interface Sheet { name: string; rows: CellValue[][]; missingResults?: number }
export class SheetError extends Error {}

export const MAX_CELLS = 2_000_000;
/** Excel's own limits. */
const MAX_ROWS = 1_048_576, MAX_COLS = 16_384, MAX_TEXT = 32_767;

const pad = (n: number) => String(n).padStart(2, "0");
/** Dates as ISO text. Excel stores no time zone, so the reader's UTC fields are the cell's own. */
export function dateText(d: Date): string {
  if (Number.isNaN(d.getTime())) return "";
  // Excel keeps whole seconds as fractions of a day; round away the leftover milliseconds.
  const t = new Date(Math.round(d.getTime() / 1000) * 1000);
  const time = `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}:${pad(t.getUTCSeconds())}`;
  if (t.getUTCFullYear() < 1900 || (t.getUTCFullYear() === 1904 && t.getUTCMonth() === 0 && t.getUTCDate() === 1)) return time;
  const day = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  return time === "00:00:00" ? day : `${day} ${time}`;
}
const plain = (v: CellValue) => v instanceof Date ? dateText(v) : v;

/** Drops empty rows and columns at the end, which formatted sheets often have thousands of. */
export function trimRows(rows: CellValue[][]): CellValue[][] {
  const used = (v: CellValue | undefined) => v !== null && v !== undefined && v !== "";
  let height = 0, width = 0;
  rows.forEach((r, i) => { for (let c = r.length - 1; c >= 0; c--) if (used(r[c])) { height = i + 1; width = Math.max(width, c + 1); break; } });
  return rows.slice(0, height).map(r => Array.from({ length: width }, (_, c) => r[c] ?? null));
}

export const sheetToCsv = (rows: CellValue[][], delimiter: Delimiter, safe: boolean): string => writeCsv(rows.map(r => r.map(plain)), delimiter, safe);

export function sheetToJson(rows: CellValue[][], header: boolean): string {
  if (!header) return JSON.stringify(rows.map(r => r.map(plain)), null, 2);
  const [head, ...body] = rows;
  const names = (head ?? []).map((h, i) => String(plain(h) ?? "").trim() || `column${i + 1}`);
  const seen = new Set<string>();
  const keys = names.map(n => {
    let k = n;
    for (let i = 2; seen.has(k) || (k !== n && names.includes(k)); i++) k = `${n}_${i}`;
    seen.add(k);
    return k;
  });
  return JSON.stringify(body.map(r => Object.fromEntries(keys.map((k, i) => [k, plain(r[i] ?? null)]))), null, 2);
}

/** Only numbers that survive the trip unchanged: not 007, +91…, 1e5, or IDs longer than 15 digits. */
export function toCell(s: string): CellValue {
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s) && s.replace(/[-.]/g, "").length <= 15 && s !== "-0") return Number(s);
  if (s === "TRUE" || s === "true") return true;
  if (s === "FALSE" || s === "false") return false;
  return s === "" ? null : s;
}

/** CSV or JSON text to rows, whichever it is. */
export function textToRows(text: string, detect: boolean): { rows: CellValue[][]; kind: "CSV" | "JSON" } {
  const body = text.replace(/^\uFEFF/, "");
  if (!body.trim()) throw new SheetError("This file is empty.");
  if (body.includes("\0")) throw new SheetError("This doesn't look like a CSV or JSON text file. Save it as UTF-8 text first.");
  if (/^\s*[[{]/.test(body)) {
    let value: unknown;
    try { value = JSON.parse(body); } catch { value = undefined; }
    if (value !== undefined) return { kind: "JSON", rows: jsonRows(value) };
  }
  let raw: string[][];
  try { raw = parseCsv(body, detectDelimiter(body), true); } catch (e) { throw new SheetError(`This CSV couldn't be read. ${(e as Error).message}`); }
  return { kind: "CSV", rows: raw.map(r => r.map(s => detect ? toCell(s) : s === "" ? null : s)) };
}

function jsonRows(value: unknown): CellValue[][] {
  const items = Array.isArray(value) ? value : [value];
  if (!items.length) throw new SheetError("The JSON list is empty.");
  const cell = (v: unknown): CellValue => v === null || v === undefined ? null : typeof v === "number" || typeof v === "boolean" ? v : typeof v === "string" ? v : JSON.stringify(v);
  if (items.every(Array.isArray)) return (items as unknown[][]).map(r => r.map(cell));
  let flat: Record<string, unknown>[];
  try { flat = items.map(x => flattenFields(x, ".", true)); } catch (e) { throw new SheetError((e as Error).message); }
  const cols = [...new Set(flat.flatMap(r => Object.keys(r)))];
  return [cols, ...flat.map(r => cols.map(c => cell(r[c])))];
}

export function checkSize(rows: CellValue[][]): void {
  const width = rows.reduce((n, r) => Math.max(n, r.length), 0);
  if (rows.length > MAX_ROWS || width > MAX_COLS) throw new SheetError(`An Excel sheet holds up to ${MAX_ROWS.toLocaleString("en")} rows and ${MAX_COLS.toLocaleString("en")} columns. Split the file first.`);
  if (rows.length * width > MAX_CELLS) throw new SheetError(`This has more than ${MAX_CELLS.toLocaleString("en")} cells. Split the file first.`);
  if (rows.some(r => r.some(v => typeof v === "string" && v.length > MAX_TEXT))) throw new SheetError(`One cell has more than ${MAX_TEXT.toLocaleString("en")} characters, the most Excel allows.`);
}

/** A sheet name Excel accepts: up to 31 characters, none of : \ / ? * [ ], unique ignoring case. */
export function sheetName(name: string, used: Set<string>): string {
  // eslint-disable-next-line no-control-regex
  const base = name.replace(/\.[^.]+$/, "").replace(/[:\\/?*[\]\u0000-\u001f]/g, " ").replace(/^'+|'+$/g, "").trim().slice(0, 31) || "Sheet";
  let n = base;
  for (let i = 2; used.has(n.toLowerCase()) || n.toLowerCase() === "history"; i++) n = `${base.slice(0, 31 - ` (${i})`.length)} (${i})`;
  used.add(n.toLowerCase());
  return n;
}

