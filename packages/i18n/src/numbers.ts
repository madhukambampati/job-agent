/** Local display/input rules, independent of currency conversion or tax jurisdiction. */
export function currencyDigits(currency?: string): number {
  return currency ? new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2 : 2;
}

export function canonicalLocaleNumber(raw: string, locale: string): string | null {
  let s = raw.trim().replace(/[\u061c\u200e\u200f\u2066-\u2069]/g, "");
  if (!s) return null;
  s = [...s].map(ch => {
    const cp = ch.codePointAt(0)!;
    for (const start of [0x660, 0x6f0, 0x966, 0xc66]) if (cp >= start && cp <= start + 9) return String(cp - start);
    return ch;
  }).join("");
  const exponent = /^(.+)[eE]([+-]?\d+)$/.exec(s);
  if (exponent) {
    const mantissa = canonicalLocaleNumber(exponent[1]!, locale), result = `${mantissa}e${exponent[2]}`;
    return mantissa !== null && Number.isFinite(Number(result)) ? result : null;
  }
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567.8);
  const decimal = parts.find(p => p.type === "decimal")?.value ?? ".", group = parts.find(p => p.type === "group")?.value;
  s = s.replace(/\u066b/g, decimal).replace(/\u066c/g, group ?? ",");
  if (group) s = s.replace(/(?<=\d)[ \u00a0\u202f_](?=\d)/g, group);
  const esc = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Keep canonical defaults such as 9.5 usable in comma-decimal interfaces. Local grouped
  // inputs such as Spanish 1.234 remain grouped; use 1,234 for a decimal in that locale.
  if (decimal !== "." && !s.includes(decimal) && /^[+-]?\d*\.\d+$/.test(s) && (group !== "." || !/^[+-]?\d{1,3}\.\d{3}$/.test(s))) {
    return Number.isFinite(Number(s)) ? s : null;
  }
  const pieces = s.split(decimal);
  if (pieces.length > 2) return null;
  let whole = pieces[0]!;
  const fraction = pieces[1];
  if (group && whole.includes(group)) {
    const g = esc(group), indian = /(?:^|-)(?:IN)$/i.test(locale) || ["hi", "te"].includes(locale);
    const valid = indian ? new RegExp(`^[+-]?(?:\\d{1,3}|\\d{1,2}(?:${g}\\d{2})*)${g}\\d{3}$`) : new RegExp(`^[+-]?\\d{1,3}(?:${g}\\d{3})+$`);
    if (!valid.test(whole)) return null;
    whole = whole.split(group).join("");
  }
  if (!/^[+-]?\d*$/.test(whole) || fraction !== undefined && !/^\d*$/.test(fraction) || !/\d/.test(whole + (fraction ?? ""))) return null;
  const canonical = whole + (fraction === undefined ? "" : `.${fraction}`);
  return Number.isFinite(Number(canonical)) ? canonical : null;
}

export function parseLocaleNumber(raw: string, locale: string): number | null {
  const value = canonicalLocaleNumber(raw, locale);
  return value === null ? null : Number(value);
}

export function parseCanonicalNumber(raw: string): number | null {
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim()) && Number.isFinite(Number(raw)) ? Number(raw) : null;
}

/** Input presentation never feeds grouped text back into the calculation's stored value. */
export function formatDecimalInput(raw: string, locale: string): string {
  if (parseCanonicalNumber(raw) === null) return raw;
  if (/e/i.test(raw)) return new Intl.NumberFormat(locale, { maximumSignificantDigits: 21 }).format(Number(raw));
  const negative = raw.startsWith("-"), [whole = "0", tail = ""] = raw.replace(/^[+-]/, "").split(".");
  const n = BigInt(whole || "0");
  const base = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(negative ? n === 0n ? -0 : -n : n);
  if (!tail) return base;
  const decimal = new Intl.NumberFormat(locale).formatToParts(1.1).find(p => p.type === "decimal")!.value;
  const digit = new Intl.NumberFormat(locale, { useGrouping: false });
  return base + decimal + [...tail].map(ch => digit.format(Number(ch))).join("");
}

/** Formats arbitrarily large fixed-decimal results without passing the whole value through Number. */
export function formatAmount(n: number | string, locale: string, currency?: string, precision?: number): string {
  const digits = precision ?? currencyDigits(currency);
  const f = new Intl.NumberFormat(locale, { ...(currency ? { style: "currency", currency } : {}), minimumFractionDigits: digits, maximumFractionDigits: digits });
  if (typeof n === "number") return f.format(n);
  const match = /^([+-]?)(\d+)(?:\.(\d*))?$/.exec(n);
  if (!match) throw new Error("The calculated amount is not a valid decimal.");
  const negative = match[1] === "-", scale = 10n ** BigInt(digits), fraction = (match[3] ?? "").padEnd(digits + 1, "0");
  const minor = BigInt(match[2]!) * scale + BigInt(fraction.slice(0, digits) || "0") + (fraction[digits]! >= "5" ? 1n : 0n);
  const whole = minor / scale, tail = String(minor % scale).padStart(digits, "0");
  const digit = new Intl.NumberFormat(locale, { useGrouping: false });
  return f.formatToParts(negative ? whole === 0n ? -0 : -whole : whole).map(p => p.type === "fraction" ? [...tail].map(ch => digit.format(Number(ch))).join("") : p.value).join("");
}

export function indianUnits(n: number | string): string {
  const value = Math.abs(Number(n));
  if (!Number.isFinite(value) || value < 100_000) return "";
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Number(n) / (value >= 10_000_000 ? 10_000_000 : 100_000))} ${value >= 10_000_000 ? "crore" : "lakh"}`;
}
