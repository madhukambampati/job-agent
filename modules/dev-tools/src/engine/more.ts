/** Second batch: escapes, hex/binary, Morse, ciphers, cron, chmod, CSS and HTML clean-up, text extraction and styling, validators, calculators, time zones. */

import { taxCents } from "./money";

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

// ---------------------------------------------------------------- Escapes and encodings

export function jsonEscape(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

export function jsonUnescape(text: string): string {
  const t = text.trim();
  const body = t.startsWith('"') && t.endsWith('"') && t.length > 1 ? t : `"${t.replace(/(^|[^\\])"/g, '$1\\"')}"`;
  try { return JSON.parse(body) as string; } catch { throw new Error("This contains an escape JSON doesn't allow (valid ones are \\n, \\t, \\\", \\\\, \\/, \\b, \\f, \\r and \\uXXXX)."); }
}

export function textToHex(text: string, sep = " "): string {
  return Array.from(enc.encode(text), (b) => b.toString(16).padStart(2, "0")).join(sep);
}

export function hexToText(hex: string): string {
  const h = hex.replace(/0x/gi, "").replace(/[\s,:-]/g, "");
  if (!/^[0-9a-f]*$/i.test(h)) throw new Error("Hexadecimal uses only 0–9 and a–f.");
  if (h.length % 2) throw new Error("Hexadecimal bytes come in pairs of digits; one digit is missing.");
  const b = new Uint8Array(h.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  try { return dec.decode(b); } catch { throw new Error("These bytes aren't UTF-8 text."); }
}

export const textToBinary = (text: string) => Array.from(enc.encode(text), (b) => b.toString(2).padStart(8, "0")).join(" ");

export function binaryToText(bin: string): string {
  const groups = bin.trim().split(/\s+/).filter(Boolean);
  const bits = groups.length === 1 ? groups[0]!.match(/.{1,8}/g) ?? [] : groups;
  if (!bits.every((g) => /^[01]{1,8}$/.test(g))) throw new Error("Binary uses only 0 and 1, in groups of up to 8.");
  try { return dec.decode(new Uint8Array(bits.map((g) => parseInt(g, 2)))); } catch { throw new Error("These bytes aren't UTF-8 text."); }
}

const MORSE: Record<string, string> = { A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-", Y: "-.--", Z: "--..", "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.", ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--", "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...", ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", _: "..--.-", '"': ".-..-.", $: "...-..-", "@": ".--.-." };
const FROM_MORSE = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

export function toMorse(text: string): { text: string; skipped: string[] } {
  const skipped = new Set<string>();
  const out = text.toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/\s+/).filter(Boolean).map((w) => [...w].map((c) => MORSE[c] ?? (skipped.add(c), "")).filter(Boolean).join(" ")).filter(Boolean).join(" / ");
  return { text: out, skipped: [...skipped] };
}

export function fromMorse(code: string): string {
  return code.trim().split(/\s*[/|]\s*|\s{3,}/).map((w) => w.trim().split(/\s+/).filter(Boolean).map((c) => { const t = FROM_MORSE[c.replace(/[•·]/g, ".").replace(/[−–—_]/g, "-")]; if (!t) throw new Error(`"${c}" isn't a Morse code letter.`); return t; }).join("")).join(" ");
}

/** Caesar shift of Latin letters (ROT13 is a shift of 13). Other characters are kept. */
export function caesar(text: string, shift: number): string {
  const s = ((shift % 26) + 26) % 26;
  return text.replace(/[a-z]/gi, (c) => { const base = c <= "Z" ? 65 : 97; return String.fromCharCode(((c.charCodeAt(0) - base + s) % 26) + base); });
}

// ---------------------------------------------------------------- Cron

const FIELDS = [
  { name: "minute", min: 0, max: 59 },
  { name: "hour", min: 0, max: 23 },
  { name: "day of the month", min: 1, max: 31 },
  { name: "month", min: 1, max: 12, names: ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] },
  { name: "day of the week", min: 0, max: 7, names: ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] },
] as const;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MACROS: Record<string, string> = { "@yearly": "0 0 1 1 *", "@annually": "0 0 1 1 *", "@monthly": "0 0 1 * *", "@weekly": "0 0 * * 0", "@daily": "0 0 * * *", "@midnight": "0 0 * * *", "@hourly": "0 * * * *" };

/** Expands one cron field into its sorted values. */
function expand(field: string, f: (typeof FIELDS)[number]): number[] {
  const out = new Set<number>();
  for (const part of field.split(",")) {
    const [range, stepS] = part.split("/");
    const step = stepS === undefined ? 1 : Number(stepS);
    if (!Number.isInteger(step) || step < 1) throw new Error(`"${part}" has an invalid step in the ${f.name} field.`);
    const val = (v: string) => {
      const up = v.toUpperCase();
      const named = "names" in f ? (f.names as readonly string[]).indexOf(up) : -1;
      const n = named >= 0 ? named + (f.name === "month" ? 1 : 0) : Number(v);
      if (!/^\d+$/.test(v) && named < 0) throw new Error(`"${v}" isn't valid in the ${f.name} field.`);
      if (n < f.min || n > f.max) throw new Error(`${n} is outside ${f.min}–${f.max} for the ${f.name}.`);
      return n;
    };
    let lo: number, hi: number;
    if (range === "*") { lo = f.min; hi = f.name === "day of the week" ? 6 : f.max; }
    else if (range!.includes("-")) { const [a, b] = range!.split("-"); lo = val(a!); hi = val(b!); if (lo > hi) throw new Error(`"${range}" runs backwards in the ${f.name} field.`); }
    else { lo = val(range!); hi = stepS === undefined ? lo : f.max; }
    for (let v = lo; v <= hi; v += step) out.add(f.name === "day of the week" && v === 7 ? 0 : v);
  }
  return [...out].sort((a, b) => a - b);
}

const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const pad2 = (n: number) => String(n).padStart(2, "0");

export interface CronInfo { description: string; next: Date[] }

/** Explains a standard 5-field cron expression in English and lists the next runs (in the given zone offset: local time). */
export function explainCron(expr: string, from = new Date(), count = 5): CronInfo {
  const raw = MACROS[expr.trim().toLowerCase()] ?? expr.trim();
  const parts = raw.split(/\s+/);
  if (parts.length === 6) throw new Error("This has 6 fields. Standard cron has 5 (minute hour day month weekday); a seconds or year field is used only by some systems (Quartz, AWS).");
  if (parts.length !== 5) throw new Error("A cron expression has 5 fields: minute, hour, day of the month, month and day of the week.");
  const [mi, ho, dom, mon, dow] = parts.map((p, i) => expand(p, FIELDS[i]!));
  const all = (i: number) => parts[i] === "*";
  let time: string;
  if (all(0) && all(1)) time = "Every minute";
  else if (/^\*\/\d+$/.test(parts[0]!) && all(1)) time = `Every ${parts[0]!.slice(2)} minutes`;
  else if (all(1)) time = `At minute ${list(mi!.map(String))} of every hour`;
  else if (mi!.length * ho!.length <= 6) time = `At ${list(ho!.flatMap((h) => mi!.map((m) => `${pad2(h)}:${pad2(m)}`)))}`;
  else time = `At minute ${list(mi!.map(String))} past hour ${list(ho!.map(String))}`;
  const days: string[] = [];
  if (!all(2)) days.push(`on day ${list(dom!.map(String))} of the month`);
  if (!all(4)) days.push(`${all(2) ? "" : "or "}on ${list(dow!.map((d) => DAYS[d]!))}`);
  const months = all(3) ? "" : ` in ${list(mon!.map((m) => MONTHS[m - 1]!))}`;
  const description = `${time}${days.length ? ", " + days.join(" ") : ""}${months}.`;
  // Next runs: step minute by minute (bounded), honouring cron's day-of-month OR day-of-week rule.
  const next: Date[] = [];
  const d = new Date(from.getTime());
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + 1);
  const domOk = (x: Date) => dom!.includes(x.getDate()), dowOk = (x: Date) => dow!.includes(x.getDay());
  for (let i = 0; i < 600_000 && next.length < count; i++) {
    const dayOk = all(2) && all(4) ? true : all(2) ? dowOk(d) : all(4) ? domOk(d) : domOk(d) || dowOk(d);
    if (!mon!.includes(d.getMonth() + 1) || !dayOk) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0, 0); continue; }
    if (!ho!.includes(d.getHours())) { d.setHours(d.getHours() + 1, 0, 0, 0); continue; }
    if (mi!.includes(d.getMinutes())) next.push(new Date(d.getTime()));
    d.setMinutes(d.getMinutes() + 1);
  }
  return { description, next };
}

// ---------------------------------------------------------------- chmod

export function chmod(input: string): { octal: string; symbolic: string; table: [string, string, string, string][] } {
  const t = input.trim();
  let bits: number;
  if (/^[0-7]{3,4}$/.test(t)) bits = parseInt(t, 8);
  else if (/^[-d]?[r-][w-][xsS-][r-][w-][xsS-][r-][w-][xtT-]$/.test(t)) {
    const s = t.length === 10 ? t.slice(1) : t;
    bits = [...s].reduce((acc, c) => acc * 2 + (c === "-" || c === "S" || c === "T" ? 0 : 1), 0);
    if (/[sS]/.test(s[2]!)) bits |= 0o4000;
    if (/[sS]/.test(s[5]!)) bits |= 0o2000;
    if (/[tT]/.test(s[8]!)) bits |= 0o1000;
  } else throw new Error("Type permissions as three octal digits (such as 755) or as rwxr-xr-x.");
  const sym = [6, 3, 0].map((sh, index) => {
    const v = (bits >> sh) & 7;
    const special = bits & [0o4000, 0o2000, 0o1000][index]!;
    const execute = special ? index === 2 ? (v & 1 ? "t" : "T") : (v & 1 ? "s" : "S") : v & 1 ? "x" : "-";
    return (v & 4 ? "r" : "-") + (v & 2 ? "w" : "-") + execute;
  }).join("");
  const yes = (v: number, m: number) => (v & m ? "Yes" : "No");
  const table = (["Owner", "Group", "Others"] as const).map((who, i) => { const v = (bits >> (6 - 3 * i)) & 7; return [who, yes(v, 4), yes(v, 2), yes(v, 1)] as [string, string, string, string]; });
  return { octal: bits.toString(8).padStart(3, "0"), symbolic: sym, table };
}

// ---------------------------------------------------------------- CSS and HTML

/** Removes comments and unneeded whitespace from CSS, leaving strings and url() untouched. */
export function minifyCss(css: string): string {
  let out = "", i = 0;
  while (i < css.length) {
    const c = css[i]!;
    if (c === "/" && css[i + 1] === "*") { const e = css.indexOf("*/", i + 2); if (e < 0) throw new Error("A comment (/*) is never closed."); i = e + 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < css.length && css[j] !== c) { if (css[j] === "\\") j++; j++; } if (j >= css.length) throw new Error("A quoted string is never closed."); out += css.slice(i, j + 1); i = j + 1; continue; }
    if (/\s/.test(c)) { while (i < css.length && /\s/.test(css[i]!)) i++; const prev = out[out.length - 1] ?? "", next = css[i] ?? ""; if (prev && next && !/[{}:;,>+~(]/.test(prev) && !/[{}:;,>+~)!]/.test(next)) out += " "; continue; }
    out += c; i++;
  }
  return out.replace(/;}/g, "}");
}

export function formatCss(css: string, indent = "  "): string {
  const min = minifyCss(css);
  let out = "", depth = 0, inStr: string | null = null;
  for (let i = 0; i < min.length; i++) {
    const c = min[i]!;
    if (inStr) { out += c; if (c === inStr && min[i - 1] !== "\\") inStr = null; continue; }
    if (c === '"' || c === "'") { inStr = c; out += c; continue; }
    if (c === "{") { depth++; out += " {\n" + indent.repeat(depth); }
    else if (c === "}") { depth = Math.max(0, depth - 1); out = out.replace(/\s*$/, "") + ";\n" + indent.repeat(depth) + "}\n" + indent.repeat(depth); out = out.replace(/\{;\n/g, "{\n").replace(/};\n/g, "}\n"); }
    else if (c === ";") out += ";\n" + indent.repeat(depth);
    else if (c === ":" && depth > 0 && !/\([^)]*$/.test(out.slice(out.lastIndexOf("\n")))) out += ": ";
    else out += c;
  }
  return out.replace(/;;/g, ";").replace(/\n\s*\n/g, "\n").replace(/[ \t]+$/gm, "").trim() + "\n";
}

const BLOCK = /^(p|div|br|li|tr|h[1-6]|section|article|header|footer|ul|ol|table|blockquote|pre|hr|address|aside|dd|dl|dt|fieldset|figcaption|figure|form|main|nav|summary|details|caption)$/i;

/** Plain text from HTML: tags removed, scripts and styles dropped, entities decoded, block elements become line breaks. Nothing is rendered or run. */
export function stripHtml(html: string, keepLines = true): string {
  let s = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, "");
  s = s.replace(/<\/?([a-z][a-z0-9]*)\b[^>]*>/gi, (_, tag: string) => (BLOCK.test(tag) ? (keepLines ? "\n" : " ") : tag.toLowerCase() === "td" || tag.toLowerCase() === "th" ? " " : ""));
  s = s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e: string) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " } as Record<string, string>)[e.toLowerCase()] ?? m));
  if (!keepLines) return s.replace(/\s+/g, " ").trim();
  return s.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
}

// ---------------------------------------------------------------- Text

export function wordFrequency(text: string, o: { ignoreCase?: boolean; skipCommon?: boolean; min?: number } = {}): [string, number][] {
  const COMMON = new Set("the a an and or but of to in on at for with by from is are was were be been it this that as not no so if then than there their they we you he she i my your our his her its me us them do does did have has had will would can could should may might".split(" "));
  const counts = new Map<string, number>();
  for (const w of text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’-][\p{L}\p{M}\p{N}]+)*/gu) ?? []) {
    const k = o.ignoreCase === false ? w : w.toLocaleLowerCase();
    if (o.skipCommon && COMMON.has(k.toLowerCase())) continue;
    if ([...k].length < (o.min ?? 1)) continue;
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function removeLineBreaks(text: string, mode: "space" | "paragraphs" | "none"): string {
  if (mode === "paragraphs") return text.split(/\r?\n\s*\r?\n/).map((p) => p.replace(/\s*\r?\n\s*/g, " ").trim()).filter(Boolean).join("\n\n");
  return text.replace(/\s*\r?\n\s*/g, mode === "space" ? " " : "").trim();
}

export function prefixSuffix(text: string, prefix: string, suffix: string, skipEmpty = true): string {
  return text.split(/\r?\n/).map((l) => (skipEmpty && !l.trim() ? l : `${prefix}${l}${suffix}`)).join("\n");
}

const unescapeSep = (s: string) => s.replace(/\\n/g, "\n").replace(/\\t/g, "\t");

export function joinLines(text: string, sep: string, skipEmpty = true): string {
  return text.split(/\r?\n/).map((l) => l.trim()).filter((l) => !skipEmpty || l).join(unescapeSep(sep));
}

export function splitText(text: string, sep: string, trim = true, keepEmpty = false): string {
  if (!sep) throw new Error("Type what to split at, such as , or ;.");
  return text.split(unescapeSep(sep)).map((x) => (trim ? x.trim() : x)).filter((x) => keepEmpty || x !== "").join("\n");
}

export function wrapText(text: string, width: number): string {
  return text.split("\n").map((line) => {
    const words = line.split(/(\s+)/).filter((w) => w !== "");
    const out: string[] = [];
    let cur = "";
    for (const w of words) {
      if (/^\s+$/.test(w)) { if (cur) cur += " "; continue; }
      if ([...cur].length + [...w].length > width && cur.trim()) { out.push(cur.trimEnd()); cur = ""; }
      cur += w;
    }
    out.push(cur.trimEnd());
    return out.join("\n");
  }).join("\n");
}

export type ExtractKind = "emails" | "urls" | "numbers" | "phones" | "hashtags" | "mentions";
const EXTRACT: Record<ExtractKind, RegExp> = {
  emails: /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu,
  urls: /\bhttps?:\/\/[^\s<>"'`]+[^\s<>"'`.,;:!?)\]]/gi,
  numbers: /-?\d+(?:[.,]\d+)*/g,
  phones: /\+?\d[\d\s().-]{7,}\d/g,
  hashtags: /(?<![\p{L}\p{N}_])#[\p{L}\p{N}_]+/gu,
  mentions: /(?<![\p{L}\p{N}_@.])@[A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)*/gu,
};

export function extract(text: string, kind: ExtractKind, unique = true): string[] {
  const found = (text.match(EXTRACT[kind]) ?? []).map((x) => x.trim());
  return unique ? [...new Set(found)] : found;
}

const FLIP: Record<string, string> = { a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z", A: "∀", B: "ꓭ", C: "Ɔ", D: "ꓷ", E: "Ǝ", F: "Ⅎ", G: "⅁", H: "H", I: "I", J: "ſ", K: "ꓘ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Ό", R: "ꓤ", S: "S", T: "⊥", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z", "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ", "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0", ".": "˙", ",": "'", "'": ",", '"': "„", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", _: "‾", "&": "⅋" };

export function upsideDown(text: string): string {
  const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter(undefined, {granularity:"grapheme"}) : null;
  return text.split("\n").map(line => {
    const parts = segmenter ? Array.from(segmenter.segment(line), s => s.segment) : line.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
    return parts.reverse().map(c => (FLIP[c[0]!] ?? c[0]!) + c.slice(1)).join("");
  }).join("\n");
}

const STYLES: Record<string, [number, number, number?]> = {
  // [capital A, small a, digit 0] code points of Unicode's mathematical alphanumeric blocks.
  "Bold": [0x1d400, 0x1d41a, 0x1d7ce],
  "Italic": [0x1d434, 0x1d44e],
  "Bold italic": [0x1d468, 0x1d482],
  "Script": [0x1d49c, 0x1d4b6],
  "Bold script": [0x1d4d0, 0x1d4ea],
  "Fraktur": [0x1d504, 0x1d51e],
  "Double-struck": [0x1d538, 0x1d552, 0x1d7d8],
  "Sans-serif": [0x1d5a0, 0x1d5ba, 0x1d7e2],
  "Sans-serif bold": [0x1d5d4, 0x1d5ee, 0x1d7ec],
  "Monospace": [0x1d670, 0x1d68a, 0x1d7f6],
};
// Letters that live outside the blocks (the "holes" in the Unicode tables).
const HOLES: Record<string, string> = { "Italic:h": "ℎ", "Script:B": "ℬ", "Script:E": "ℰ", "Script:F": "ℱ", "Script:H": "ℋ", "Script:I": "ℐ", "Script:L": "ℒ", "Script:M": "ℳ", "Script:R": "ℛ", "Script:e": "ℯ", "Script:g": "ℊ", "Script:o": "ℴ", "Fraktur:C": "ℭ", "Fraktur:H": "ℌ", "Fraktur:I": "ℑ", "Fraktur:R": "ℜ", "Fraktur:Z": "ℨ", "Double-struck:C": "ℂ", "Double-struck:H": "ℍ", "Double-struck:N": "ℕ", "Double-struck:P": "ℙ", "Double-struck:Q": "ℚ", "Double-struck:R": "ℝ", "Double-struck:Z": "ℤ" };

/** Text in Unicode letter styles (for bios and posts). Screen readers may read these poorly. */
export function fancyText(text: string): [string, string][] {
  const out: [string, string][] = Object.entries(STYLES).map(([name, [A, a, zero]]) => [name, [...text].map((c) => {
    const hole = HOLES[`${name}:${c}`];
    if (hole) return hole;
    if (c >= "A" && c <= "Z") return String.fromCodePoint(A + c.charCodeAt(0) - 65);
    if (c >= "a" && c <= "z") return String.fromCodePoint(a + c.charCodeAt(0) - 97);
    if (zero && c >= "0" && c <= "9") return String.fromCodePoint(zero + c.charCodeAt(0) - 48);
    return c;
  }).join("")]);
  out.push(["Circled", [...text].map((c) => (c >= "A" && c <= "Z" ? String.fromCodePoint(0x24b6 + c.charCodeAt(0) - 65) : c >= "a" && c <= "z" ? String.fromCodePoint(0x24d0 + c.charCodeAt(0) - 97) : c >= "1" && c <= "9" ? String.fromCodePoint(0x2460 + c.charCodeAt(0) - 49) : c === "0" ? "⓪" : c)).join("")]);
  out.push(["Full width", [...text].map((c) => (c >= "!" && c <= "~" ? String.fromCodePoint(c.charCodeAt(0) + 0xfee0) : c === " " ? "　" : c)).join("")]);
  out.push(["Upside down", upsideDown(text)]);
  return out;
}

// ---------------------------------------------------------------- Validators (format and check digits only)

export function validateIban(input: string): { valid: boolean; formatted: string; country: string; reason?: string } {
  if (/[^A-Za-z0-9\s-]/.test(input)) return { valid: false, formatted: "", country: "—", reason: "Use only the Latin letters A–Z and digits 0–9 in an IBAN." };
  const s = input.replace(/[\s-]/g, "").toUpperCase();
  const LEN: Record<string, number> = { AD: 24, AE: 23, AT: 20, BE: 16, BG: 22, BH: 22, BR: 29, CH: 21, CY: 28, CZ: 24, DE: 22, DK: 18, EE: 20, ES: 24, FI: 18, FR: 27, GB: 22, GI: 23, GR: 27, HR: 21, HU: 28, IE: 22, IL: 23, IS: 26, IT: 27, KW: 30, KZ: 20, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MT: 31, NL: 18, NO: 15, PK: 24, PL: 28, PT: 25, QA: 29, RO: 24, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27, TR: 26, UA: 29 };
  const formatted = s.replace(/(.{4})/g, "$1 ").trim();
  const country = /^[A-Z]{2}/.test(s) ? s.slice(0, 2) : "—";
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(s)) return { valid: false, formatted, country, reason: "An IBAN starts with a two-letter country code and two check digits, then letters and digits." };
  if (LEN[country] && s.length !== LEN[country]) return { valid: false, formatted, country, reason: `IBANs from ${country} have ${LEN[country]} characters; this has ${s.length}.` };
  const moved = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let r = 0;
  for (const d of moved) r = (r * 10 + Number(d)) % 97;
  return r === 1 ? { valid: true, formatted, country } : { valid: false, formatted, country, reason: "The check digits don't match: there is a typing mistake." };
}

const GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** India GSTIN: format and check character (mod 36). It can't tell whether the number is registered. */
export function validateGstin(input: string): { valid: boolean; state?: string; pan?: string; reason?: string } {
  const raw = input.trim();
  if (!/^[A-Za-z0-9]{15}$/.test(raw)) return { valid: false, reason: "Enter 15 English letters and digits without spaces." };
  const s = raw.toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s)) return { valid: false, reason: "This check supports the common PAN-based format with two state digits, a PAN, an entity character, Z and a check character. Other formats are outside its scope." };
  let sum = 0;
  for (let i = 0; i < 14; i++) { const v = GST_CHARS.indexOf(s[i]!) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + (v % 36); }
  const check = GST_CHARS[(36 - (sum % 36)) % 36];
  return check === s[14] ? { valid: true, state: s.slice(0, 2), pan: s.slice(2, 12) } : { valid: false, reason: "The checksum does not match. Recheck all 15 characters against the source, including the prefix." };
}

export function validateIsbn(input: string): { valid: boolean; isbn10?: string; isbn13?: string; reason?: string } {
  const s = input.replace(/[\s-]/g, "").toUpperCase();
  const check13 = (d: string) => { const sum = [...d.slice(0, 12)].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0); return String((10 - (sum % 10)) % 10); };
  const check10 = (d: string) => { const sum = [...d.slice(0, 9)].reduce((a, c, i) => a + Number(c) * (10 - i), 0); const r = (11 - (sum % 11)) % 11; return r === 10 ? "X" : String(r); };
  if (/^\d{9}[\dX]$/.test(s)) {
    if (check10(s) !== s[9]) return { valid: false, reason: `The last character should be ${check10(s)}.` };
    const t = "978" + s.slice(0, 9);
    return { valid: true, isbn10: s, isbn13: t + check13(t) };
  }
  if (/^97[89]\d{10}$/.test(s)) {
    if (check13(s) !== s[12]) return { valid: false, reason: `The last digit should be ${check13(s)}.` };
    const ten = s.startsWith("978") ? s.slice(3, 12) + check10(s.slice(3, 12) + "0") : undefined;
    return { valid: true, isbn13: s, isbn10: ten };
  }
  return { valid: false, reason: "An ISBN has 10 characters (the last may be X) or 13 digits starting 978 or 979." };
}

// ---------------------------------------------------------------- Calculators

/** Supported inputs, shared with the calculator controls. Reject outliers instead of changing the measurement. */
export const BMI_LIMITS = {
  weight: { min: 1, max: 500 },
  height: { min: 30, max: 260 },
} as const;

export function bmi(weightKg: number, heightCm: number): { bmi: number; category: string } {
  const { weight, height } = BMI_LIMITS;
  if (!Number.isFinite(weightKg) || weightKg < weight.min || weightKg > weight.max) {
    throw new Error(`Enter a weight between ${weight.min} and ${weight.max} kg.`);
  }
  if (!Number.isFinite(heightCm) || heightCm < height.min || heightCm > height.max) {
    throw new Error(`Enter a height between ${height.min} and ${height.max} cm.`);
  }
  const v = weightKg / (heightCm / 100) ** 2;
  const category = v < 18.5 ? "Underweight" : v < 25 ? "Healthy weight" : v < 30 ? "Overweight" : "Obesity";
  return { bmi: Math.round(v * 10) / 10, category };
}

export function taxAmount(amount: number, rate: number, mode: "add" | "remove"): { net: number; tax: number; gross: number } {
  const { net, tax, gross } = taxCents(amount, rate, mode);
  return { net: Number(net) / 100, tax: Number(tax) / 100, gross: Number(gross) / 100 };
}

export function stats(text: string): { count: number; sum: number; mean: number; median: number; modes: number[]; min: number; max: number; range: number; sd: number; sampleSd: number | null } {
  const source = text.trim();
  if (!source) throw new Error("Type some numbers, separated by spaces, commas or new lines.");
  // Validate complete entries. Extracting digit runs changes −.5 into 5 and silently drops typos.
  const s = source.split(/\s*[,;]\s*|\s+/).map((entry, i) => {
    const value = Number(entry);
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(entry) || !Number.isFinite(value)) {
      throw new Error('Check value ' + (i + 1) + '. Enter a number at each position and separate values with spaces, commas or new lines.');
    }
    return value;
  }).sort((a, b) => a - b);
  const n = s.length, sum = s.reduce((a, b) => a + b, 0), mean = sum / n;
  const median = n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
  const freq = new Map<number, number>();
  let top = 0;
  for (const x of s) {
    const count = (freq.get(x) ?? 0) + 1;
    freq.set(x, count);
    top = Math.max(top, count);
  }
  const modes = top > 1 ? [...freq].filter(([, c]) => c === top).map(([v]) => v) : [];
  const sq = s.reduce((a, x) => a + (x - mean) ** 2, 0);
  if (!Number.isFinite(sq) || !Number.isFinite(sum)) throw new Error("These numbers are too large to calculate the statistics.");
  return { count: n, sum, mean, median, modes, min: s[0]!, max: s[n - 1]!, range: s[n - 1]! - s[0]!, sd: Math.sqrt(sq / n), sampleSd: n > 1 ? Math.sqrt(sq / (n - 1)) : null };
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

export function aspectRatio(w: number, h: number): { ratio: string; decimal: number } {
  if (!(w > 0 && h > 0) || !Number.isInteger(w) || !Number.isInteger(h)) throw new Error("Type a whole width and height above zero.");
  const g = gcd(w, h);
  return { ratio: `${w / g}:${h / g}`, decimal: Math.round((w / h) * 10000) / 10000 };
}

const UNITS = ["B", "KB", "MB", "GB", "TB", "PB"];

/** Converts a data size, showing both decimal (1 KB = 1000 B) and binary (1 KiB = 1024 B) units. */
export function dataSize(value: number, unit: string): { decimal: [string, string][]; binary: [string, string][] } {
  const [base, power] = unit.endsWith("iB") ? [1024, UNITS.indexOf(unit.replace("iB", "B").replace("KB", "KB"))] : [1000, UNITS.indexOf(unit)];
  if (power < 0) throw new Error("Unknown unit.");
  const bytes = value * base ** power;
  const fmt = (n: number) => (n >= 1e15 || (n > 0 && n < 1e-6) ? n.toExponential(4) : String(Math.round(n * 1e6) / 1e6));
  return {
    decimal: UNITS.map((u, i) => [u, fmt(bytes / 1000 ** i)]),
    binary: UNITS.map((u, i) => [i ? u.replace("B", "iB") : u, fmt(bytes / 1024 ** i)]),
  };
}

/** Offset in minutes of a zone at a moment (positive east of UTC). */
export function zoneOffset(zone: string, at: Date): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
  return Math.round((asUtc - at.getTime()) / 60000);
}

/** The instant at which the wall-clock time `local` (YYYY-MM-DD HH:mm) happens in `zone`. */
export function zonedTime(local: string, zone: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})$/.exec(local.trim());
  if (!m) throw new Error("Type the date and time as YYYY-MM-DD HH:MM, for example 2026-12-06 14:30.");
  const guess = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  const check = new Date(guess);
  if (check.getUTCFullYear() !== +m[1]! || check.getUTCMonth() !== +m[2]! - 1 || check.getUTCDate() !== +m[3]! || +m[4]! > 23 || +m[5]! > 59) throw new Error("Enter a real calendar date and a time from 00:00 to 23:59.");
  // Both sides of an offset transition can map to the same wall time, or neither can.
  const offsets = new Set([-1,0,1].map(d => zoneOffset(zone, new Date(guess + d * 86400000))));
  const instants = Array.from(offsets, offset => new Date(guess - offset * 60000))
    .filter(t => t.getTime() + zoneOffset(zone,t) * 60000 === guess);
  if (!instants.length) throw new Error("This local time does not exist because the clocks move forward. Choose a time outside the skipped interval.");
  if (instants.length > 1) throw new Error("This local time occurs twice when the clocks move back. Choose an unambiguous time or use UTC.");
  return instants[0]!;
}

export function formatInZone(d: Date, zone: string): string {
  const off = zoneOffset(zone, d);
  const sign = off >= 0 ? "+" : "-";
  return `${d.toLocaleString("en-GB", { timeZone: zone, weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })} (UTC${sign}${String(Math.floor(Math.abs(off) / 60)).padStart(2, "0")}:${String(Math.abs(off) % 60).padStart(2, "0")})`;
}

const HTTP: [number, string, string][] = [
  [100, "Continue", "The server got the request headers; send the body."], [101, "Switching Protocols", "The server is switching protocol (for example to WebSocket)."], [103, "Early Hints", "Preload hints sent before the final response."],
  [200, "OK", "The request succeeded."], [201, "Created", "A new resource was created."], [202, "Accepted", "Accepted for processing, not finished yet."], [204, "No Content", "Succeeded, with nothing to return."], [206, "Partial Content", "Part of the resource, as asked with a Range header."],
  [301, "Moved Permanently", "The resource has a new permanent URL."], [302, "Found", "Temporarily at another URL."], [303, "See Other", "Get the result from another URL with GET."], [304, "Not Modified", "The cached copy is still valid."], [307, "Temporary Redirect", "Temporarily at another URL; repeat the same method."], [308, "Permanent Redirect", "Permanently at another URL; repeat the same method."],
  [400, "Bad Request", "The request is malformed."], [401, "Unauthorized", "Authentication is needed or failed."], [403, "Forbidden", "Authenticated, but not allowed."], [404, "Not Found", "The server could not find the requested resource or is unwilling to disclose it."], [405, "Method Not Allowed", "This method isn't supported here."], [406, "Not Acceptable", "No version matches the Accept headers."], [408, "Request Timeout", "The client took too long to send the request."], [409, "Conflict", "Conflicts with the resource's current state."], [410, "Gone", "Removed permanently."], [411, "Length Required", "A Content-Length header is needed."], [412, "Precondition Failed", "An If-… header condition was false."], [413, "Content Too Large", "The request body is too large."], [414, "URI Too Long", "The URL is too long."], [415, "Unsupported Media Type", "The body's format isn't supported."], [416, "Range Not Satisfiable", "The requested range is outside the resource."], [418, "I'm a teapot", "An April Fools' joke code (RFC 2324)."], [422, "Unprocessable Content", "Well-formed but semantically invalid (often validation errors)."], [425, "Too Early", "Refused to risk processing a replayed request."], [426, "Upgrade Required", "Switch to another protocol."], [428, "Precondition Required", "The request must be conditional."], [429, "Too Many Requests", "Rate limit reached; wait (see Retry-After)."], [431, "Request Header Fields Too Large", "Headers are too large."], [451, "Unavailable For Legal Reasons", "Blocked for legal reasons."],
  [500, "Internal Server Error", "The server failed unexpectedly."], [501, "Not Implemented", "The server doesn't support this function."], [502, "Bad Gateway", "An upstream server sent an invalid response."], [503, "Service Unavailable", "Overloaded or down for maintenance."], [504, "Gateway Timeout", "An upstream server didn't answer in time."], [505, "HTTP Version Not Supported", "This HTTP version isn't supported."], [507, "Insufficient Storage", "The server can't store the representation."], [511, "Network Authentication Required", "Sign in to the network (captive portal)."],
];

export function httpStatus(query: string): [string, string, string][] {
  const q = query.trim().toLowerCase();
  const rows = HTTP.filter(([c, n, d]) => !q || String(c).startsWith(q) || (q.length > 1 && /^\dxx$/.test(q) && String(c)[0] === q[0]) || n.toLowerCase().includes(q) || d.toLowerCase().includes(q));
  return rows.map(([c, n, d]) => [String(c), n, d]);
}

const MIME: [string, string][] = [["html", "text/html"], ["htm", "text/html"], ["css", "text/css"], ["js", "text/javascript"], ["mjs", "text/javascript"], ["json", "application/json"], ["xml", "application/xml"], ["txt", "text/plain"], ["csv", "text/csv"], ["tsv", "text/tab-separated-values"], ["md", "text/markdown"], ["yaml", "application/yaml"], ["yml", "application/yaml"], ["pdf", "application/pdf"], ["zip", "application/zip"], ["gz", "application/gzip"], ["tar", "application/x-tar"], ["7z", "application/x-7z-compressed"], ["rar", "application/vnd.rar"], ["doc", "application/msword"], ["docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"], ["xls", "application/vnd.ms-excel"], ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], ["ppt", "application/vnd.ms-powerpoint"], ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"], ["odt", "application/vnd.oasis.opendocument.text"], ["ods", "application/vnd.oasis.opendocument.spreadsheet"], ["rtf", "application/rtf"], ["epub", "application/epub+zip"], ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["png", "image/png"], ["gif", "image/gif"], ["webp", "image/webp"], ["avif", "image/avif"], ["svg", "image/svg+xml"], ["ico", "image/vnd.microsoft.icon"], ["bmp", "image/bmp"], ["tif", "image/tiff"], ["tiff", "image/tiff"], ["heic", "image/heic"], ["heif", "image/heif"], ["mp3", "audio/mpeg"], ["wav", "audio/wav"], ["ogg", "audio/ogg"], ["opus", "audio/opus"], ["m4a", "audio/mp4"], ["aac", "audio/aac"], ["flac", "audio/flac"], ["weba", "audio/webm"], ["mp4", "video/mp4"], ["webm", "video/webm"], ["mov", "video/quicktime"], ["mkv", "video/x-matroska"], ["avi", "video/x-msvideo"], ["mpeg", "video/mpeg"], ["woff", "font/woff"], ["woff2", "font/woff2"], ["ttf", "font/ttf"], ["otf", "font/otf"], ["wasm", "application/wasm"], ["ics", "text/calendar"], ["vcf", "text/vcard"], ["apk", "application/vnd.android.package-archive"], ["exe", "application/vnd.microsoft.portable-executable"], ["sh", "application/x-sh"], ["py", "text/x-python"], ["bin", "application/octet-stream"]];

export function mimeLookup(query: string): [string, string][] {
  const q = query.trim().toLowerCase().replace(/^\*?\./, "");
  return MIME.filter(([e, m]) => !q || e === q || e.startsWith(q) || m.includes(q)).map(([e, m]) => [`.${e}`, m]);
}

/** JSON to XML: object keys become elements, arrays repeat their parent element, scalars become text. */
export function jsonToXml(value: unknown, root = "root"): string {
  const name = (k: string) => { const n = k.replace(/[^A-Za-z0-9_.-]/g, "_"); return /^[A-Za-z_]/.test(n) ? n : `_${n}`; };
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const node = (k: string, v: unknown, pad: string): string => {
    if (Array.isArray(v)) return v.map((x) => node(k, x, pad)).join("");
    if (v && typeof v === "object") {
      const children = new Set<string>();
      const inner = Object.entries(v).map(([ck, cv]) => {
        const child = name(ck);
        if (children.has(child)) throw new Error(`Two keys would become the XML element "${child}". Rename one of the keys before converting.`);
        children.add(child);
        return node(child, cv, pad + "  ");
      }).join("");
      return inner ? `${pad}<${k}>\n${inner}${pad}</${k}>\n` : `${pad}<${k}/>\n`;
    }
    if (v === null) return `${pad}<${k}/>\n`;
    return `${pad}<${k}>${esc(String(v))}</${k}>\n`;
  };
  const top = Array.isArray(value) ? { item: value } : value;
  return `<?xml version="1.0" encoding="UTF-8"?>\n${node(name(root), top, "")}`;
}
