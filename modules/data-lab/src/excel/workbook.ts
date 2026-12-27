/// <reference types="./saxen" />
import { strFromU8, unzipSync } from "fflate";
import { Parser } from "saxen";
import { MAX_CELLS, SheetError } from "./engine";

// The value reader discards visibility and turns elapsed times into calendar
// dates. Read just this metadata from the same, size-checked workbook first.
type Attrs = Record<string, string>;
function scan(part: Uint8Array | undefined, open: (name: string, attrs: Attrs) => void, text?: (value: string) => void, close?: (name: string) => void) {
  if (!part) throw new SheetError("A worksheet or its visibility information is missing. Save the workbook as .xlsx and try again.");
  const parser = new Parser();
  const local = (name: string) => name.slice(name.lastIndexOf(":") + 1);
  parser.on("openTag", (tag, attributes, decode) => {
    const attrs = attributes();
    for (const key of Object.keys(attrs)) if (attrs[key]!.includes("&")) attrs[key] = decode(attrs[key]!);
    open(local(tag), attrs);
  });
  if (text) parser.on("text", text);
  if (close) parser.on("closeTag", name => close(local(name)));
  parser.on("warn", e => { throw e; });
  parser.on("error", e => { throw e; });
  parser.parse(strFromU8(part));
}

function elapsedStyles(styles?: Uint8Array) {
  const formats = new Map<number, string>([[46, "[h]:mm:ss"]]);
  const elapsed = new Map<number, string>();
  let inCells = false, index = 0;
  if (styles) scan(styles, (name, a) => {
    if (name === "numFmt" && a.formatCode && /\[(hh?|mm?|ss?)\]/i.test(a.formatCode)) formats.set(Number(a.numFmtId), a.formatCode.toLowerCase());
    if (name === "cellXfs") inCells = true;
    if (name === "xf" && inCells) {
      const format = formats.get(Number(a.numFmtId));
      if (format) elapsed.set(index, format);
      index++;
    }
  }, undefined, name => { if (name === "cellXfs") inCells = false; });
  return elapsed;
}

function duration(days: number, format: string) {
  // The raw value is a fraction of a day in both the 1900 and 1904 systems.
  const seconds = Math.round(Math.abs(days) * 86_400);
  const pad = (n: number) => String(n).padStart(2, "0");
  const sign = days < 0 ? "-" : "";
  if (/\[ss?\]/.test(format)) return sign + seconds;
  const mins = Math.floor(seconds / 60);
  const suffix = format.includes("s") || seconds % 60 ? ":" + pad(seconds % 60) : "";
  if (/\[mm?\]/.test(format)) return sign + mins + suffix;
  const hours = Math.floor(mins / 60);
  return sign + (format.includes("[hh]") ? pad(hours) : hours) + ":" + pad(mins % 60) + suffix;
}

function inspectSheet(bytes: Uint8Array | undefined, elapsed: Map<number, string>) {
  const rows = new Set<number>(), cols = new Set<number>();
  const missingResults: { row: number; column: number }[] = [];
  let formula = false, hasValue = false;
  const times: { row: number; column: number; value: string }[] = [];
  const hidden = (flag?: string) => flag !== undefined && flag !== "false" && flag !== "0";
  let row = 0, column = 0, width = 0, height = 0, format: string | undefined, inValue = false;
  scan(bytes, (name, a) => {
    if (name === "col" && (hidden(a.hidden) || Number(a.width) === 0)) {
      const min = Number(a.min), max = Number(a.max);
      if (!(Number.isInteger(min) && Number.isInteger(max) && min >= 1 && min <= max && max <= 16_384)) throw new Error("Invalid column range");
      for (let i = min; i <= max; i++) cols.add(i - 1);
    } else if (name === "row") {
      row = a.r ? Number(a.r) : row + 1;
      if (!Number.isInteger(row) || row < 1 || row > 1_048_576) throw new Error("Invalid row");
      column = 0;
      if (hidden(a.hidden) || Number(a.ht) === 0) rows.add(row - 1);
    } else if (name === "c") {
      formula = hasValue = false;
      if (a.r) {
        const ref = /^([A-Z]{1,3})(\d+)$/.exec(a.r);
        if (!ref || Number(ref[2]) !== row) throw new Error("Invalid cell address");
        column = 0;
        for (const letter of ref[1]!) column = column * 26 + letter.charCodeAt(0) - 64;
      } else column++;
      width = Math.max(width, column);
      height = Math.max(height, row);
      if (width > 16_384 || width * height > MAX_CELLS) throw new SheetError("This worksheet is too large. Split it into sheets with up to 2,000,000 cells each.");
      format = !a.t || a.t === "n" ? elapsed.get(Number(a.s ?? 0)) : undefined;
    } else if (name === "f") formula = true;
    else if (name === "v") inValue = true;
  }, value => {
    if (inValue && value.trim()) hasValue = true;
    if (inValue && format && value.trim() && Number.isFinite(Number(value))) times.push({ row: row - 1, column: column - 1, value: duration(Number(value), format) });
  }, name => {
    if (name === "v") inValue = false;
    if (name === "c") {
      if (formula && !hasValue) missingResults.push({ row: row - 1, column: column - 1 });
      format = undefined;
    }
  });
  return { rows, cols, times, missingResults };
}

export function inspectWorkbook(bytes: Uint8Array) {
  const parts = unzipSync(bytes, { filter: f => ["xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml"].includes(f.name) });
  const elapsed = elapsedStyles(parts["xl/styles.xml"]);
  const targets = new Map<string, string>();
  scan(parts["xl/_rels/workbook.xml.rels"], (tag, a) => {
    if (tag === "Relationship" && a.Id && a.Target && a.TargetMode !== "External") targets.set(a.Id, a.Target.startsWith("/") ? a.Target.slice(1) : "xl/" + a.Target);
  });
  const sheets: { name: string; path: string; hidden: boolean }[] = [];
  scan(parts["xl/workbook.xml"], (tag, a) => {
    if (tag !== "sheet") return;
    const id = Object.keys(a).find(key => key.endsWith(":id"));
    const path = id && targets.get(a[id]!);
    if (!path || !a.name) throw new Error("Missing sheet relationship");
    sheets.push({ name: a.name, path, hidden: a.state !== undefined && a.state !== "visible" });
  });
  const paths = new Set(sheets.map(s => s.path));
  if (paths.size !== sheets.length) throw new Error("Duplicate sheet relationship");
  const data = unzipSync(bytes, { filter: f => paths.has(f.name) });
  return sheets.map(s => ({ ...s, ...inspectSheet(data[s.path], elapsed) }));
}
