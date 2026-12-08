/** Text utilities. Pure functions; nothing leaves the page. */

export interface TextStats { characters: number; charactersNoSpaces: number; words: number; sentences: number; paragraphs: number; lines: number; readingMinutes: number; speakingMinutes: number }

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

/** Counts user-perceived characters (an emoji or "é" counts once) and words in any script. */
export function stats(text: string): TextStats {
  const characters = graphemes ? [...graphemes.segment(text)].length : [...text].length;
  const noSpace = text.replace(/\s/g, "");
  const charactersNoSpaces = graphemes ? [...graphemes.segment(noSpace)].length : [...noSpace].length;
  const words = segmenter ? [...segmenter.segment(text)].filter((s) => s.isWordLike).length : (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  const sentences = text.trim() ? (text.match(/[^.!?।]+(?:[.!?।]+|$)/gu) ?? []).filter((s) => /[\p{L}\p{N}]/u.test(s)).length : 0;
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const lines = text ? text.split("\n").length : 0;
  return { characters, charactersNoSpaces, words, sentences, paragraphs, lines, readingMinutes: words / 238, speakingMinutes: words / 140 };
}

/** The most frequent words (3+ letters), lower-cased. */
export function topWords(text: string, n = 10): [string, number][] {
  const m = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]{2,}/gu) ?? []) m.set(w, (m.get(w) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}

export type CaseMode = "upper" | "lower" | "title" | "sentence" | "camel" | "snake" | "kebab" | "alternating";

// Combining marks (\p{M}) stay in the word: Telugu, Hindi and other scripts write vowels with them (QA audit).
const words = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);

export function convertCase(s: string, mode: CaseMode): string {
  switch (mode) {
    case "upper": return s.toUpperCase();
    case "lower": return s.toLowerCase();
    case "title": return s.toLowerCase().replace(/(^|[\s\-("“'])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    case "sentence": return s.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    case "camel": return s.split("\n").map((l) => words(l).map((w, i) => (i ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w.toLowerCase())).join("")).join("\n");
    case "snake": return s.split("\n").map((l) => words(l).map((w) => w.toLowerCase()).join("_")).join("\n");
    case "kebab": return s.split("\n").map((l) => words(l).map((w) => w.toLowerCase()).join("-")).join("\n");
    case "alternating": { let i = 0; return [...s].map((c) => (/\p{L}/u.test(c) ? (i++ % 2 ? c.toUpperCase() : c.toLowerCase()) : c)).join(""); }
  }
}

export interface CleanOptions {
  trimLines?: boolean;
  collapseSpaces?: boolean;
  removeBlankLines?: boolean;
  removeDuplicates?: boolean;
  duplicatesIgnoreCase?: boolean;
  sort?: "none" | "asc" | "desc" | "length" | "reverse" | "natural";
  removeLineBreaks?: boolean;
}

/** Line-based clean-up. Returns the text and how many duplicate lines were removed. */
export function clean(text: string, o: CleanOptions): { text: string; removed: number } {
  let lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (o.trimLines) lines = lines.map((l) => l.trim());
  if (o.collapseSpaces) lines = lines.map((l) => l.replace(/[ \t\u00a0]+/g, " "));
  if (o.removeBlankLines) lines = lines.filter((l) => l.trim());
  let removed = 0;
  if (o.removeDuplicates) {
    const seen = new Set<string>();
    lines = lines.filter((l) => { const k = o.duplicatesIgnoreCase ? l.toLowerCase() : l; if (seen.has(k)) { removed++; return false; } seen.add(k); return true; });
  }
  const coll = new Intl.Collator(undefined, { sensitivity: "base" });
  const nat = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
  switch (o.sort) {
    case "asc": lines.sort(coll.compare); break;
    case "desc": lines.sort((a, b) => coll.compare(b, a)); break;
    case "natural": lines.sort(nat.compare); break;
    case "length": lines.sort((a, b) => a.length - b.length || coll.compare(a, b)); break;
    case "reverse": lines.reverse(); break;
  }
  return { text: o.removeLineBreaks ? lines.join(" ").replace(/ {2,}/g, " ") : lines.join("\n"), removed };
}

export type DiffOp = { op: "same" | "add" | "del"; text: string };

/**
 * Line diff using the longest common subsequence (Myers would be faster; inputs are capped).
 * Throws if the comparison would be too large to run instantly.
 */
export function diffLines(a: string, b: string, o: { ignoreCase?: boolean; ignoreSpace?: boolean } = {}): DiffOp[] {
  const A = a.replace(/\r\n?/g, "\n").split("\n"), B = b.replace(/\r\n?/g, "\n").split("\n");
  if (A.length * B.length > 25_000_000) throw new RangeError("Too many lines to compare at once (limit: about 5,000 lines each).");
  const key = (s: string) => { let k = o.ignoreSpace ? s.replace(/\s+/g, " ").trim() : s; if (o.ignoreCase) k = k.toLowerCase(); return k; };
  const ka = A.map(key), kb = B.map(key);
  // Trim common prefix and suffix first: most real diffs are small.
  let start = 0;
  while (start < ka.length && start < kb.length && ka[start] === kb[start]) start++;
  let endA = ka.length, endB = kb.length;
  while (endA > start && endB > start && ka[endA - 1] === kb[endB - 1]) { endA--; endB--; }
  const n = endA - start, m = endB - start;
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = ka[start + i] === kb[start + j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffOp[] = A.slice(0, start).map((t) => ({ op: "same", text: t }));
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && ka[start + i] === kb[start + j]) { out.push({ op: "same", text: A[start + i] }); i++; j++; }
    else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { out.push({ op: "add", text: B[start + j] }); j++; }
    else { out.push({ op: "del", text: A[start + i] }); i++; }
  }
  return out.concat(A.slice(endA).map((t) => ({ op: "same", text: t })));
}
