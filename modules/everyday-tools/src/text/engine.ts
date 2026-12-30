/** Text utilities. Pure functions; nothing leaves the page. */

export interface TextStats { characters: number; charactersNoSpaces: number; words: number; sentences: number; paragraphs: number; lines: number; readingMinutes: number; speakingMinutes: number }

const segmenter = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "word" }) : null;
const graphemes = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;

function countCharacters(text: string): number {
  if (!graphemes) return [...text].length;
  let count = 0;
  const segments = graphemes.segment(text)[Symbol.iterator]();
  while (!segments.next().done) count++;
  return count;
}

function characterCounts(text: string) {
  if (/\P{ASCII}/u.test(text)) {
    // Removing spaces can join previously separate combining sequences.
    return { characters: countCharacters(text), charactersNoSpaces: countCharacters(text.replace(/\s/g, "")) };
  }
  // CRLF is the only multi-code-unit ASCII grapheme. In browsers without
  // Segmenter the original code-point fallback counts CR and LF separately.
  let characters = text.length, charactersNoSpaces = text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 32 || (c >= 9 && c <= 13)) charactersNoSpaces--;
    if (graphemes && c === 10 && text.charCodeAt(i - 1) === 13) characters--;
  }
  return { characters, charactersNoSpaces };
}

function countWords(text: string): number {
  if (!segmenter) return (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  let count = 0;
  for (const part of segmenter.segment(text)) if (part.isWordLike) count++;
  return count;
}

/** Counts user-perceived characters (an emoji or "é" counts once) and words in any script. */
export function stats(text: string): TextStats {
  const { characters, charactersNoSpaces } = characterCounts(text);
  const words = countWords(text);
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
 * Bit-parallel longest common subsequence, from the ends of both inputs.
 * A set bit at (i,j) means the LCS of the two suffixes gets shorter when
 * we skip B[j]. This is all the information needed to recover the same
 * edits as the full score table, including its preference for additions
 * on ties. Store 32 adjacent columns per word, rightmost column in bit 0.
 */
function suffixSteps(a: string[], b: string[], start: number, n: number, m: number) {
  const steps = new Uint32Array(n * Math.ceil(m / 32));
  // In each row, carry the shifted-out high bit plus a possible borrow
  // from subtraction. The initial 1 starts a new subsequence.
  if (!n || !m) return steps;
  const carry = new Uint8Array(n).fill(1);
  for (let block = 0; block * 32 < m; block++) {
    const matches = new Map<string, number>();
    const right = start + m - 1 - block * 32;
    for (let bit = 0; bit < 32 && right - bit >= start; bit++) {
      const key = b[right - bit];
      matches.set(key, (matches.get(key) ?? 0) | (1 << bit));
    }
    let below = 0;
    for (let i = n - 1; i >= 0; i--) {
      // For each LCS length keep its earliest reachable match. Subtracting
      // the shifted boundaries clears all but the first candidate per gap.
      const candidates = (below | (matches.get(a[start + i]) ?? 0)) >>> 0;
      const boundaries = ((below << 1) >>> 0) + carry[i];
      carry[i] = (below >>> 31) + Number(candidates < boundaries);
      below = candidates & ~(candidates - boundaries);
      steps[block * n + i] = below;
    }
  }
  return steps;
}

/** Line diff with a bounded work limit, including repeated and blank lines. */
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
  const steps = suffixSteps(ka, kb, start, n, m);
  const canSkipB = (i: number, j: number) => {
    const bit = m - 1 - j;
    return (steps[(bit >>> 5) * n + i] & (1 << (bit & 31))) === 0;
  };
  const out: DiffOp[] = A.slice(0, start).map((t) => ({ op: "same", text: t }));
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && ka[start + i] === kb[start + j]) { out.push({ op: "same", text: A[start + i] }); i++; j++; }
    else if (j < m && (i >= n || canSkipB(i, j))) { out.push({ op: "add", text: B[start + j] }); j++; }
    else { out.push({ op: "del", text: A[start + i] }); i++; }
  }
  return out.concat(A.slice(endA).map((t) => ({ op: "same", text: t })));
}
