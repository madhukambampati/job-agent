/** People for bulk certificates and cards: one row each, with named columns. */
export interface People { columns: string[]; rows: Record<string, string>[] }
export const MAX_PEOPLE = 1000;

/** The first row names the columns, unless there is one column that doesn't look like a heading. */
export function peopleFrom(table: string[][]): People {
  const rows = table.map(r => r.map(c => c.trim())).filter(r => r.some(Boolean));
  if (!rows.length) throw new Error("Add at least one name.");
  const single = rows.every(r => r.filter(Boolean).length <= 1), headed = !single || /^(full |student'?s? |candidate )?name$/i.test(rows[0]![0]!);
  const columns = headed ? rows[0]!.map((c, i) => c || `Column ${i + 1}`) : ["Name"];
  const seen = new Set<string>();
  columns.forEach((c, i) => { let n = c; for (let k = 2; seen.has(n.toLowerCase()); k++) n = `${c} ${k}`; seen.add(n.toLowerCase()); columns[i] = n; });
  const data = headed ? rows.slice(1) : rows;
  if (!data.length) throw new Error("Add at least one row under the headings.");
  if (data.length > MAX_PEOPLE) throw new Error("Use up to 1,000 people at a time.");
  return { columns, rows: data.map(r => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""]))) };
}
/** Puts a person's values where {Column} is written. Unknown names stay as they are, so a mistake shows. */
export const fill = (text: string, row: Record<string, string>) => text.replace(/\{([^{}]+)\}/g, (m, key: string) => { const k = Object.keys(row).find(c => c.toLowerCase() === key.trim().toLowerCase()); return k === undefined ? m : row[k]!; });
export const unknownNames = (text: string, columns: string[]) => [...new Set([...text.matchAll(/\{([^{}]+)\}/g)].map(m => m[1]!.trim()))].filter(k => !columns.some(c => c.toLowerCase() === k.toLowerCase()));
/** Safe, different file names for each person. */
export function fileNames(rows: Record<string, string>[], column: string): string[] {
  const used = new Set<string>();
  return rows.map((r, i) => { const base = (r[column] ?? "").replace(/[^\p{L}\p{M}\p{N} ._-]+/gu, "").trim().slice(0, 60) || `${i + 1}`; let n = base; for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base}-${k}`; used.add(n.toLowerCase()); return n; });
}
