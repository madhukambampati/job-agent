/** Text utilities: case conversion, slugs, line sorting and de-duplication, find and replace, reversal, line numbers, Unicode details, placeholder text. */

const graphemes = (s: string) => [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(s)].map((x) => x.segment);

/** Splits into words at spaces, punctuation and camelCase boundaries. */
export function words(s: string): string[] {
  return s
    .replace(/([\p{Ll}\d])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2")
    .split(/[^\p{L}\p{M}\p{N}']+/u)
    .filter(Boolean);
}

export type Case = "upper" | "lower" | "title" | "sentence" | "camel" | "pascal" | "snake" | "kebab" | "constant" | "dot" | "alternating" | "inverse";

const cap = (w: string) => w.charAt(0).toLocaleUpperCase() + w.slice(1).toLocaleLowerCase();
const SMALL = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "in", "nor", "of", "on", "or", "the", "to", "up", "via", "vs"]);

export function convertCase(s: string, c: Case): string {
  switch (c) {
    case "upper": return s.toLocaleUpperCase();
    case "lower": return s.toLocaleLowerCase();
    case "title": {
      let i = 0;
      return s.replace(/[\p{L}\p{M}\p{N}']+/gu, (w) => { const first = i++ === 0; return !first && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : cap(w); });
    }
    case "sentence": return s.toLocaleLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase());
    case "alternating": { let i = 0; return [...s].map((ch) => (/\p{L}/u.test(ch) ? (i++ % 2 ? ch.toLocaleUpperCase() : ch.toLocaleLowerCase()) : ch)).join(""); }
    case "inverse": return [...s].map((ch) => (ch === ch.toLocaleUpperCase() ? ch.toLocaleLowerCase() : ch.toLocaleUpperCase())).join("");
  }
  // The code cases work line by line, so a list of names converts in one go.
  return s.split("\n").map((line) => {
    const w = words(line).map((x) => x.toLocaleLowerCase());
    if (!w.length) return line;
    switch (c) {
      case "camel": return w[0] + w.slice(1).map(cap).join("");
      case "pascal": return w.map(cap).join("");
      case "snake": return w.join("_");
      case "kebab": return w.join("-");
      case "constant": return w.join("_").toLocaleUpperCase();
      case "dot": return w.join(".");
    }
    return line;
  }).join("\n");
}

/** A URL slug: accents removed, lower case, words joined by the separator. */
export function slugify(s: string, sep = "-", maxLength = 80): string {
  const base = s
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/ß/g, "ss").replace(/æ/gi, "ae").replace(/ø/gi, "o").replace(/đ/gi, "d").replace(/ł/gi, "l")
    .replace(/&/g, " and ")
    .toLowerCase()
    // Keep combining marks (\p{M}): Hindi, Telugu and other scripts write vowels with them. Latin
    // accents were already removed above, so only marks that belong to the word remain.
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, sep)
    .replace(new RegExp(`^${sep === "." ? "\\." : sep}+|${sep === "." ? "\\." : sep}+$`, "g"), "")
    .normalize("NFC");
  if (base.length <= maxLength) return base;
  const cut = base.slice(0, maxLength);
  const at = cut.lastIndexOf(sep);
  return at > maxLength / 2 ? cut.slice(0, at) : cut;
}

export type SortBy = "alpha" | "natural" | "numeric" | "length" | "reverse" | "random";

export interface SortOptions { by: SortBy; descending?: boolean; caseSensitive?: boolean; unique?: boolean; trim?: boolean; removeEmpty?: boolean; random?: () => number }

export function sortLines(text: string, o: SortOptions): string {
  let lines = text.split(/\r?\n/);
  if (o.trim) lines = lines.map((l) => l.trim());
  if (o.removeEmpty) lines = lines.filter((l) => l.trim());
  if (o.unique) lines = dedupe(lines, o.caseSensitive ?? false, false);
  const coll = new Intl.Collator(undefined, { numeric: o.by === "natural", sensitivity: o.caseSensitive ? "variant" : "base" });
  const num = (l: string) => { const m = /-?\d+(?:[.,]\d+)?/.exec(l); return m ? Number(m[0].replace(",", ".")) : Number.POSITIVE_INFINITY; };
  if (o.by === "reverse") lines.reverse();
  else if (o.by === "random") {
    const r = o.random ?? (() => crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32);
    for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [lines[i], lines[j]] = [lines[j]!, lines[i]!]; }
  } else {
    lines.sort((a, b) => (o.by === "numeric" ? num(a) - num(b) || coll.compare(a, b) : o.by === "length" ? [...a].length - [...b].length || coll.compare(a, b) : coll.compare(a, b)));
    if (o.descending) lines.reverse();
  }
  return lines.join("\n");
}

function dedupe(lines: string[], caseSensitive: boolean, trimCompare: boolean): string[] {
  const seen = new Set<string>();
  return lines.filter((l) => { const k = (trimCompare ? l.trim() : l); const key = caseSensitive ? k : k.toLocaleLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
}

export function removeDuplicateLines(text: string, o: { caseSensitive?: boolean; trim?: boolean; removeEmpty?: boolean } = {}): { text: string; removed: number } {
  let lines = text.split(/\r?\n/);
  const before = lines.length;
  if (o.removeEmpty) lines = lines.filter((l) => l.trim());
  lines = dedupe(lines, o.caseSensitive ?? true, o.trim ?? true);
  return { text: lines.join("\n"), removed: before - lines.length };
}

export interface ReplaceOptions { regex?: boolean; caseSensitive?: boolean; wholeWord?: boolean }

/** Replaces every match. In regex mode, $1 and $<name> refer to groups. Returns the count too. */
export function findReplace(text: string, find: string, replace: string, o: ReplaceOptions = {}): { text: string; count: number } {
  if (!find) return { text, count: 0 };
  let src = o.regex ? find : find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (o.wholeWord) src = `(?<![\\p{L}\\p{N}_])(?:${src})(?![\\p{L}\\p{N}_])`;
  let re: RegExp;
  try { re = new RegExp(src, `g${o.caseSensitive ? "" : "i"}u`); } catch (e) { throw new Error(`The pattern isn't a valid regular expression: ${(e as Error).message}`); }
  let count = 0;
  const out = text.replace(re, (...args) => {
    count++;
    if (!o.regex) return replace;
    const m = args[0] as string;
    const groups = typeof args[args.length - 1] === "object" ? (args[args.length - 1] as Record<string, string>) : undefined;
    const subs = args.slice(1, groups ? -3 : -2) as string[];
    return replace.replace(/\$(\$|&|\d{1,2}|<[^>]+>)/g, (all, k: string) => (k === "$" ? "$" : k === "&" ? m : k.startsWith("<") ? groups?.[k.slice(1, -1)] ?? "" : subs[Number(k) - 1] ?? all));
  });
  return { text: out, count };
}

export function reverseText(text: string, by: "characters" | "words" | "lines"): string {
  if (by === "lines") return text.split(/\r?\n/).reverse().join("\n");
  if (by === "words") return text.split("\n").map((l) => l.split(/(\s+)/).reverse().join("")).join("\n");
  return graphemes(text).reverse().join("");
}

export function addLineNumbers(text: string, o: { start?: number; separator?: string; pad?: boolean; skipEmpty?: boolean } = {}): string {
  // A final line break ends the last line; it doesn't start a new one to number.
  const trailing = /\r?\n$/.test(text);
  const lines = (trailing ? text.replace(/\r?\n$/, "") : text).split(/\r?\n/);
  let n = o.start ?? 1;
  const width = String((o.start ?? 1) + lines.length - 1).length;
  return lines.map((l) => (o.skipEmpty && !l.trim() ? l : `${o.pad ? String(n++).padStart(width, " ") : n++}${o.separator ?? ". "}${l}`)).join("\n") + (trailing ? "\n" : "");
}

export const removeLineNumbers = (text: string) => text.split(/\r?\n/).map((l) => l.replace(/^\s*\d+[.):\]]?\s?/, "")).join("\n");

const CATS: [RegExp, string][] = [[/\p{Lu}/u, "Uppercase letter"], [/\p{Ll}/u, "Lowercase letter"], [/\p{L}/u, "Letter"], [/\p{M}/u, "Combining mark"], [/\p{Nd}/u, "Digit"], [/\p{N}/u, "Number"], [/\p{Zs}/u, "Space"], [/\p{P}/u, "Punctuation"], [/\p{Sm}/u, "Math symbol"], [/\p{Sc}/u, "Currency symbol"], [/\p{So}/u, "Symbol"], [/\p{Cf}/u, "Invisible format character"], [/\p{Cc}/u, "Control character"]];

export interface CharInfo { char: string; codePoint: string; category: string; utf8: string; utf16: string; html: string; js: string }

/** Details of each character: code point, category, UTF-8 and UTF-16 units, and escapes. Reveals invisible characters. */
export function inspectChars(text: string, limit = 2000): CharInfo[] {
  return [...text].slice(0, limit).map((ch) => {
    const cp = ch.codePointAt(0)!;
    const hex = cp.toString(16).toUpperCase().padStart(4, "0");
    return {
      char: /\p{C}|\p{Z}/u.test(ch) ? "" : ch,
      codePoint: `U+${hex}`,
      category: CATS.find(([re]) => re.test(ch))?.[1] ?? "Other",
      utf8: [...new TextEncoder().encode(ch)].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "),
      utf16: [...Array(ch.length).keys()].map((i) => ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join(" "),
      html: `&#x${hex};`,
      js: cp > 0xffff ? `\\u{${hex}}` : `\\u${hex}`,
    };
  });
}

// The traditional Latin placeholder text (from Cicero, public domain), split into words.
const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum".split(" ");

/** Placeholder text. `random` defaults to a seeded generator so the same settings give the same text. */
export function lorem(count: number, unit: "paragraphs" | "sentences" | "words", startClassic = true, seed = 1): string {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const pick = (n: number) => Array.from({ length: n }, () => LOREM[Math.floor(rnd() * LOREM.length)]!);
  const sentence = (first: boolean) => {
    const w = first && startClassic ? [...LOREM.slice(0, 8), ...pick(Math.floor(rnd() * 6))] : pick(6 + Math.floor(rnd() * 10));
    if (w.length > 8) w[Math.floor(w.length / 2)] += ",";
    const t = w.join(" ");
    return t.charAt(0).toUpperCase() + t.slice(1) + ".";
  };
  const n = Math.max(1, Math.min(unit === "words" ? 10000 : unit === "sentences" ? 1000 : 100, Math.floor(count)));
  if (unit === "words") {
    const w = startClassic ? [...LOREM.slice(0, Math.min(n, 8)), ...pick(Math.max(0, n - 8))] : pick(n);
    const t = w.join(" ");
    return t.charAt(0).toUpperCase() + t.slice(1) + ".";
  }
  if (unit === "sentences") return Array.from({ length: n }, (_, i) => sentence(i === 0)).join(" ");
  return Array.from({ length: n }, (_, p) => Array.from({ length: 4 + Math.floor(rnd() * 4) }, (_, i) => sentence(p === 0 && i === 0)).join(" ")).join("\n\n");
}
