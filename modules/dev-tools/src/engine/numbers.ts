/** Number bases, Roman numerals, numbers in words, Unix timestamps and colour formats. */

import { canonicalLocaleNumber } from "@platform/i18n/numbers";

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";

/** Converts a whole number between bases 2–36, exactly (BigInt), keeping a minus sign. */
export function convertBase(input: string, from: number, to: number): string {
  let s = input.trim().toLowerCase().replace(/[\s_]/g, "");
  if (!s) throw new Error("Type a number.");
  const neg = s.startsWith("-");
  if (neg) s = s.slice(1);
  if (from === 16) s = s.replace(/^0x/, ""); else if (from === 2) s = s.replace(/^0b/, ""); else if (from === 8) s = s.replace(/^0o/, "");
  if (!s) throw new Error("Type a number.");
  let n = 0n;
  const B = BigInt(from);
  for (const ch of s) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= from) throw new Error(`"${ch}" isn't a digit in base ${from}${from <= 10 ? ` (use 0–${from - 1})` : ` (use 0–9 and a–${DIGITS[from - 1]})`}.`);
    n = n * B + BigInt(d);
  }
  if (n === 0n) return "0";
  let out = "";
  const T = BigInt(to);
  while (n > 0n) { out = DIGITS[Number(n % T)] + out; n /= T; }
  return (neg ? "-" : "") + out;
}

const ROMAN: [number, string][] = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];

export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw new Error("Roman numerals cover whole numbers from 1 to 3999.");
  let out = "";
  for (const [v, r] of ROMAN) while (n >= v) { out += r; n -= v; }
  return out;
}

export function fromRoman(s: string): number {
  const t = s.trim().toUpperCase();
  if (!/^[MDCLXVI]+$/.test(t)) throw new Error("Roman numerals use only the letters M, D, C, L, X, V and I.");
  let n = 0, i = 0;
  for (const [v, r] of ROMAN) while (t.startsWith(r, i)) { n += v; i += r.length; }
  if (i !== t.length || toRoman(n) !== t) throw new Error(`"${t}" isn't a correctly written Roman numeral${n > 0 && n < 4000 ? ` (${n} is written ${toRoman(n)})` : ""}.`);
  return n;
}

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function under1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r < 20 ? (r ? ONES[r] : "") : TENS[Math.floor(r / 10)] + (r % 10 ? "-" + ONES[r % 10] : "");
  return [h ? `${ONES[h]} hundred` : "", rest].filter(Boolean).join(" and ");
}

/**
 * A whole number in English words, in the international system (thousand, million, billion) or the
 * Indian system (thousand, lakh, crore). Up to 999 trillion / 99,99,999 crore.
 */
export function numberToWords(input: string | number, system: "international" | "indian" = "international"): string {
  const s = canonicalLocaleNumber(String(input), system === "indian" ? "en-IN" : "en");
  if (s === null || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)) throw new Error("Type a number such as 1234 or 1234.56.");
  const [intPart, frac] = s.replace(/^[+-]/, "").split(".");
  const n = BigInt(intPart || "0");
  if (n >= 10n ** 15n) throw new Error("Numbers up to 999 trillion are supported.");
  let words: string;
  if (n === 0n) words = "zero";
  else if (system === "indian") {
    let x = Number(n);
    const crore = Math.floor(x / 1e7); x %= 1e7;
    const lakh = Math.floor(x / 1e5); x %= 1e5;
    const thousand = Math.floor(x / 1000); x %= 1000;
    words = [crore ? `${crore >= 1000 ? numberToWords(crore, "indian") : under1000(crore)} crore` : "", lakh ? `${under1000(lakh)} lakh` : "", thousand ? `${under1000(thousand)} thousand` : "", x ? under1000(x) : ""].filter(Boolean).join(" ");
  } else {
    const scales = ["", "thousand", "million", "billion", "trillion"];
    const parts: string[] = [];
    let x = n, i = 0;
    while (x > 0n) { const chunk = Number(x % 1000n); if (chunk) parts.unshift(`${under1000(chunk)}${scales[i] ? " " + scales[i] : ""}`); x /= 1000n; i++; }
    words = parts.join(" ");
  }
  if (s.startsWith("-")) words = "minus " + words;
  if (frac) words += " point " + [...frac].map((d) => ONES[Number(d)]).join(" ");
  return words;
}

export interface TimestampResult { seconds: number; milliseconds: number; iso: string; utc: string; local: string; relative: string }

/** Reads a Unix timestamp (seconds or milliseconds, guessed by size) or a date, and gives every form. */
export function convertTimestamp(input: string, now = Date.now(), timeZone?: string): TimestampResult {
  const t = input.trim();
  let ms: number;
  if (/^-?\d+(\.\d+)?$/.test(t)) {
    const v = Number(t);
    ms = Math.abs(v) >= 1e11 ? (Math.abs(v) >= 1e14 ? v / 1000 : v) : v * 1000; // >=1e14: microseconds
  } else {
    // Check the user's calendar fields before applying a zone offset. Date.parse
    // otherwise treats e.g. February 29 in a non-leap year as March 1.
    const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i.exec(t);
    if (!m) throw new Error("Type a Unix timestamp, YYYY-MM-DD, or a date and time such as 2026-12-06 14:30 or 2026-12-06T14:30:00Z.");
    const date = new Date(m[1]! + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== m[1]) {
      throw new Error("That date doesn't exist. Check the month, day and leap year.");
    }
    ms = Date.parse(t.replace(" ", "T"));
    if (!Number.isFinite(ms) || Number(m[2]) > 23 || Number(m[3]) > 59 || Number(m[4]) > 59) {
      throw new Error("Enter a valid time from 00:00 to 23:59 and check the time zone offset.");
    }
  }
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) throw new Error("That date is out of range.");
  const diff = ms - now;
  const abs = Math.abs(diff);
  const units: [number, Intl.RelativeTimeFormatUnit][] = [[31536e6, "year"], [2592e6, "month"], [864e5, "day"], [36e5, "hour"], [6e4, "minute"], [1e3, "second"]];
  const [size, unit] = units.find(([u]) => abs >= u) ?? [1e3, "second"];
  return {
    seconds: Math.floor(ms / 1000),
    milliseconds: Math.round(ms),
    iso: d.toISOString(),
    utc: d.toUTCString(),
    local: d.toLocaleString(undefined, { dateStyle: "full", timeStyle: "long", timeZone }),
    relative: new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(Math.round(diff / size), unit),
  };
}

export interface Rgb { r: number; g: number; b: number; a: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Reads #rgb, #rrggbb(aa), rgb()/rgba(), hsl()/hsla() and a few CSS names. */
export function parseColor(s: string): Rgb {
  const t = s.trim().toLowerCase();
  const names: Record<string, string> = { black: "#000000", white: "#ffffff", red: "#ff0000", green: "#008000", blue: "#0000ff", yellow: "#ffff00", orange: "#ffa500", purple: "#800080", gray: "#808080", grey: "#808080", transparent: "#00000000" };
  const hex = names[t] ?? t;
  let m = /^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(hex);
  if (m) {
    let h = m[1]!;
    if (h.length <= 4) h = [...h].map((c) => c + c).join("");
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? Math.round((parseInt(h.slice(6, 8), 16) / 255) * 1000) / 1000 : 1 };
  }
  const nums = (body: string) => body.split(/[\s,/]+/).filter(Boolean);
  m = /^rgba?\(([^)]*)\)$/.exec(t);
  if (m) {
    const p = nums(m[1]!);
    if (p.length < 3) throw new Error("rgb() needs three values.");
    const ch = (v: string) => clamp(Math.round(v.endsWith("%") ? (parseFloat(v) * 255) / 100 : parseFloat(v)), 0, 255);
    const a = p[3] ? clamp(p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3]), 0, 1) : 1;
    if (p.slice(0, 3).some((v) => Number.isNaN(parseFloat(v)))) throw new Error("rgb() values must be numbers.");
    return { r: ch(p[0]!), g: ch(p[1]!), b: ch(p[2]!), a };
  }
  m = /^hsla?\(([^)]*)\)$/.exec(t);
  if (m) {
    const p = nums(m[1]!);
    const h = parseFloat(p[0]!), sat = parseFloat(p[1]!) / 100, l = parseFloat(p[2]!) / 100;
    if ([h, sat, l].some(Number.isNaN)) throw new Error("hsl() needs a hue and two percentages.");
    const a = p[3] ? clamp(p[3].endsWith("%") ? parseFloat(p[3]) / 100 : parseFloat(p[3]), 0, 1) : 1;
    return { ...hslToRgb(h, sat, l), a };
  }
  throw new Error("Type a colour such as #1e90ff, rgb(30, 144, 255) or hsl(210, 100%, 56%).");
}

function hslToRgb(h: number, s: number, l: number) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return { r: Math.round((r + m) * 255), g: Math.round((g + m) * 255), b: Math.round((b + m) * 255) };
}

export function rgbToHsl({ r, g, b }: Rgb) {
  const R = r / 255, G = g / 255, B = b / 255, max = Math.max(R, G, B), min = Math.min(R, G, B), l = (max + min) / 2, d = max - min;
  let h = 0;
  if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  return { h: Math.round(((h * 60) + 360) % 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export const toHex = ({ r, g, b, a }: Rgb) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("") + (a < 1 ? Math.round(a * 255).toString(16).padStart(2, "0") : "");

/** WCAG 2 relative luminance and contrast ratio. */
export function luminance({ r, g, b }: Rgb): number {
  const f = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return Math.round(((x! + 0.05) / (y! + 0.05)) * 100) / 100;
}
