/**
 * Regex tester core. Pure and synchronous; the UI runs it inside a Web Worker with a time
 * limit (see runner.ts) so a catastrophic-backtracking pattern cannot freeze the page.
 * Uses the browser's own JavaScript RegExp engine, so results match what JS code would do.
 */

export const MAX_TEXT = 1_000_000;
export const MAX_MATCHES = 5000;
export const VALID_FLAGS = "dgimsuyv";

export interface GroupResult {
  /** 1-based group number. */
  index: number;
  name?: string;
  /** undefined when the group did not take part in the match. */
  value?: string;
  start?: number;
  end?: number;
}

export interface MatchResult {
  index: number;
  end: number;
  text: string;
  groups: GroupResult[];
}

export interface RegexRequest {
  pattern: string;
  flags: string;
  text: string;
  /** When set, the response includes the result of text.replace(regex, replacement). */
  replacement?: string;
}

export type RegexResponse =
  | { ok: true; matches: MatchResult[]; truncated: boolean; replaced?: string; groupNames: string[] }
  | { ok: false; error: string };

export function validateFlags(flags: string): string | null {
  for (const f of flags) if (!VALID_FLAGS.includes(f)) return `Unknown flag "${f}". Valid flags: ${VALID_FLAGS.split("").join(" ")}`;
  if (new Set(flags).size !== flags.length) return "Each flag can be used only once";
  if (flags.includes("u") && flags.includes("v")) return 'Flags "u" and "v" cannot be combined';
  return null;
}

function compile(pattern: string, flags: string): RegExp {
  // Add "d" internally to get group positions, where the engine supports it.
  if (!flags.includes("d")) {
    try {
      return new RegExp(pattern, flags + "d");
    } catch {
      /* fall through: older engine without the d flag, or a real syntax error reported below */
    }
  }
  return new RegExp(pattern, flags);
}

/**
 * Returns the name (or undefined) of each capturing group in source order, so group N's name
 * is result[N - 1]. Skips escapes and character classes; (?: (?= (?! (?<= (?<! don't capture.
 */
export function capturingGroupNames(source: string): (string | undefined)[] {
  const out: (string | undefined)[] = [];
  let inClass = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "\\") { i++; continue; }
    if (inClass) { if (c === "]") inClass = false; continue; }
    if (c === "[") { inClass = true; continue; }
    if (c !== "(") continue;
    if (source[i + 1] !== "?") { out.push(undefined); continue; }
    const named = /^\?<([A-Za-z_$][\w$]*)>/.exec(source.slice(i + 1));
    if (named) out.push(named[1]);
  }
  return out;
}

function toMatch(m: RegExpExecArray, names: (string | undefined)[]): MatchResult {
  const indices = (m as RegExpExecArray & { indices?: ([number, number] | undefined)[] }).indices;
  const groups: GroupResult[] = [];
  for (let i = 1; i < m.length; i++) {
    const span = indices?.[i];
    groups.push({ index: i, name: names[i - 1], value: m[i], start: span?.[0], end: span?.[1] });
  }
  return { index: m.index, end: m.index + m[0].length, text: m[0], groups };
}

export function runRegex(req: RegexRequest): RegexResponse {
  const flagError = validateFlags(req.flags);
  if (flagError) return { ok: false, error: flagError };
  if (req.text.length > MAX_TEXT) return { ok: false, error: `Test text is too long (${MAX_TEXT.toLocaleString("en")} characters max)` };
  let re: RegExp;
  try {
    re = compile(req.pattern, req.flags);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }

  const names = capturingGroupNames(re.source);
  const matches: MatchResult[] = [];
  let truncated = false;
  if (re.global) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(req.text))) {
      if (matches.length >= MAX_MATCHES) { truncated = true; break; }
      matches.push(toMatch(m, names));
      // Step past empty matches so the loop always advances (by a whole code point in u/v mode).
      if (m[0] === "") {
        const cp = req.text.codePointAt(re.lastIndex);
        re.lastIndex += (re.unicode || (re as RegExp & { unicodeSets?: boolean }).unicodeSets) && cp !== undefined && cp > 0xffff ? 2 : 1;
      }
    }
  } else {
    re.lastIndex = 0;
    const m = re.exec(req.text);
    if (m) matches.push(toMatch(m, names));
  }
  const groupNames = names.filter((n): n is string => !!n);

  let replaced: string | undefined;
  if (req.replacement !== undefined) {
    re.lastIndex = 0;
    replaced = req.text.replace(re, req.replacement);
  }
  return { ok: true, matches, truncated, replaced, groupNames };
}

export interface Segment {
  text: string;
  /** Index into the matches array when this segment is a match. */
  match?: number;
}

/** Splits text into plain and matched segments for highlighting without innerHTML. */
export function segments(text: string, matches: readonly MatchResult[]): Segment[] {
  const out: Segment[] = [];
  let pos = 0;
  matches.forEach((m, i) => {
    if (m.index < pos) return; // overlapping (not produced by exec, but be safe)
    if (m.index > pos) out.push({ text: text.slice(pos, m.index) });
    out.push({ text: m.text, match: i });
    pos = m.end;
  });
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

export const CHEAT_SHEET: [string, string][] = [
  [".", "any character except a line break (all characters with the s flag)"],
  ["\\d \\w \\s", "digit, word character, whitespace"],
  ["\\D \\W \\S", "not a digit, word character, whitespace"],
  ["[abc] [^abc] [a-z]", "one of, none of, a range"],
  ["^ $", "start and end of input (of each line with the m flag)"],
  ["\\b \\B", "word boundary, not a word boundary"],
  ["* + ?", "0 or more, 1 or more, 0 or 1"],
  ["{3} {2,} {2,5}", "exactly 3, 2 or more, 2 to 5"],
  ["*? +? ??", "lazy versions (as few as possible)"],
  ["(…) (?:…)", "capturing group, non-capturing group"],
  ["(?<name>…)", "named group"],
  ["\\1 \\k<name>", "back-reference to a group"],
  ["a|b", "a or b"],
  ["(?=…) (?!…)", "followed by, not followed by"],
  ["(?<=…) (?<!…)", "preceded by, not preceded by"],
  ["\\p{L}", "a Unicode letter (needs the u or v flag)"],
];

export const FLAG_HELP: Record<string, string> = {
  g: "global: find all matches",
  i: "ignore case",
  m: "multiline: ^ and $ match at line breaks",
  s: "dotAll: . also matches line breaks",
  u: "unicode: code-point matching and \\p{…}",
  v: "unicodeSets: u plus set operations",
  y: "sticky: match only at the current position",
  d: "indices: record group positions (always on internally)",
};

/** The pattern as a JavaScript regex literal, escaping unescaped "/" and line breaks. */
export function asLiteral(pattern: string, flags: string): string {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") { out += c + (pattern[i + 1] ?? ""); i++; continue; }
    out += c === "/" ? "\\/" : c === "\n" ? "\\n" : c === "\r" ? "\\r" : c;
  }
  return `/${out || "(?:)"}/${flags}`;
}
