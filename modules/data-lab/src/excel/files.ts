import { listZip } from "@platform/image-tools/engine";
import { checkSize, sheetName, SheetError, trimRows, type CellValue, type Sheet } from "./engine";

export const MAX_BYTES = 50 * 1024 * 1024;
const MAX_EXPANDED = 400 * 1024 * 1024;

export async function readExcel(file: File): Promise<Sheet[]> {
  if (file.size > MAX_BYTES) throw new SheetError("This file is larger than 50 MB.");
  const buffer = await file.arrayBuffer(), b = new Uint8Array(buffer);
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new SheetError("This is an old .xls file or a password-protected workbook. Open it in Excel, remove the password if it has one, and save it as .xlsx first.");
  const zip = b[0] === 0x50 && b[1] === 0x4b ? listZip(b) : null;
  if (!zip?.entries.some(e => /^xl\/workbook\.xml$/i.test(e.name))) throw new SheetError(zip?.entries.some(e => /^xl\/workbook\.bin$/i.test(e.name)) ? "This is a binary .xlsb workbook. Save it as .xlsx first." : "This isn't an Excel workbook (.xlsx).");
  if (zip.totalSize > MAX_EXPANDED || zip.totalEntries > 5000) throw new SheetError("This workbook unpacks to too much data to open safely.");
  const { default: read } = await import("read-excel-file/universal-single-thread");
  let sheets;
  try {
    // Keep spaces, and long whole numbers (card or account numbers) that a JavaScript number would change.
    sheets = await read(buffer, { trim: false, parseNumber: (s: string): number | string => { const n = Number(s); return Number.isInteger(n) && !Number.isSafeInteger(n) && /^\d+$/.test(s) ? s : n; } });
  } catch { throw new SheetError("This workbook is damaged and can't be read."); }
  return sheets.map(s => ({ name: s.sheet, rows: trimRows(s.data as CellValue[][]) }));
}

export async function writeExcel(sheets: Sheet[]): Promise<Blob> {
  const { default: write } = await import("write-excel-file/universal-single-thread");
  const used = new Set<string>();
  const data = sheets.map(s => {
    checkSize(s.rows);
    const widths: number[] = [];
    s.rows.slice(0, 500).forEach(r => r.forEach((v, i) => { widths[i] = Math.max(widths[i] ?? 6, Math.min(50, String(v ?? "").length + 2)); }));
    return {
      sheet: sheetName(s.name, used),
      columns: Array.from(widths, w => ({ width: w ?? 8 })),
      // Text is written as text. A value such as =1+1 stays a harmless string, never a formula.
      data: s.rows.map(r => r.map(v => v === null ? null : typeof v === "string" ? { value: v, type: String, format: "@" } : { value: v, type: v instanceof Date ? Date : typeof v === "number" ? Number : Boolean, ...(v instanceof Date ? { format: "yyyy-mm-dd" } : {}) })),
    };
  });
  const blob = await write(data as never).toBlob();
  return new Blob([blob], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
