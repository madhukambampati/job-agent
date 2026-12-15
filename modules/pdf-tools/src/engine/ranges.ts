import { englishPdfText, type PdfText } from "./messages";

/**
 * Page ranges as people type them: "1-3, 5, 8-" (1-based, inclusive, "8-" means to the end).
 * Results are 0-based page indices.
 */
export type RangeResult = { ok: true; ranges: number[][] } | { ok: false; error: string };

export function parseRanges(text: string, pageCount: number, tx: PdfText = englishPdfText): RangeResult {
  const parts = text.split(/[,;]/).map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return { ok: false, error: tx("Enter page numbers, for example 1-3, 5, 8-.") };
  const ranges: number[][] = [];
  for (const part of parts) {
    const m = /^(\d*)\s*(?:(-|–|to)\s*(\d*))?$/i.exec(part);
    if (!m || (!m[1] && !m[3])) return { ok: false, error: tx("“{part}” isn't a page or a range. Use forms like 4, 2-6 or 8-.", { part }) };
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : pageCount) : from;
    if (from < 1 || to < 1) return { ok: false, error: tx("Pages are numbered from 1.") };
    if (from > pageCount || to > pageCount) return { ok: false, error: tx(pageCount === 1 ? "This document has 1 page. “{part}” goes past the end." : "This document has {count} pages. “{part}” goes past the end.", { count: pageCount, part }) };
    if (from > to) return { ok: false, error: tx("“{part}” runs backwards. Write the smaller number first.", { part }) };
    ranges.push(Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i));
  }
  return { ok: true, ranges };
}

/** Splits 0..pageCount-1 into consecutive groups of `size` pages. */
export function everyN(pageCount: number, size: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < pageCount; i += size) out.push(Array.from({ length: Math.min(size, pageCount - i) }, (_, k) => i + k));
  return out;
}

/** "1-3, 5" for a list of 0-based indices: used in file names and messages. */
export function describePages(indices: readonly number[]): string {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    out.push(i === j ? `${sorted[i]! + 1}` : `${sorted[i]! + 1}-${sorted[j]! + 1}`);
    i = j;
  }
  return out.join(", ");
}
