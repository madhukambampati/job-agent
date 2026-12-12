/**
 * Minimal, dependency-free translation helpers.
 *
 * - English is the source: every key must exist there. Other languages may leave keys out;
 *   a missing key falls back to English, so a partial translation never shows a raw key.
 * - `{name}` placeholders are filled from `vars`. Numbers are formatted for the locale.
 * - A message may be a plural set ({ one, other, ... }), chosen with Intl.PluralRules by `vars.count`.
 */

export type Locale = "en" | "te" | "hi" | "es" | "ar";

export interface LocaleInfo {
  code: Locale;
  /** Name in the language itself, for the language picker. */
  nativeName: string;
  englishName: string;
  dir: "ltr" | "rtl";
  /** False until a native speaker has reviewed the translation. */
  reviewed: boolean;
}

export const LOCALES: readonly LocaleInfo[] = [
  { code: "en", nativeName: "English", englishName: "English", dir: "ltr", reviewed: true },
  { code: "te", nativeName: "తెలుగు", englishName: "Telugu", dir: "ltr", reviewed: false },
  { code: "hi", nativeName: "हिन्दी", englishName: "Hindi", dir: "ltr", reviewed: false },
  { code: "es", nativeName: "Español", englishName: "Spanish", dir: "ltr", reviewed: false },
  { code: "ar", nativeName: "العربية", englishName: "Arabic", dir: "rtl", reviewed: false },
];

export const DEFAULT_LOCALE: Locale = "en";

export function isLocale(v: unknown): v is Locale {
  return LOCALES.some((l) => l.code === v);
}

export type PluralMessage = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralMessage;
export type Messages<K extends string = string> = Record<K, Message>;
export type Translations<K extends string> = Partial<Record<K, Message>>;
export type Vars = Record<string, string | number>;

/** Picks the best supported locale from the browser's preferences (e.g. "te-IN" → "te"). */
export function matchLocale(preferred: readonly string[]): Locale {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}

const PLACEHOLDER = /\{(\w+)\}/g;

export function formatMessage(template: string, locale: Locale, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(PLACEHOLDER, (m, name: string) => {
    const v = vars[name];
    if (v === undefined) return m;
    return typeof v === "number" ? new Intl.NumberFormat(locale, { maximumSignificantDigits: 21 }).format(v) : v;
  });
}

export function createTranslator<K extends string>(source: Messages<K>, translations: Partial<Record<Locale, Translations<K>>>) {
  return function translate(locale: Locale, key: K, vars?: Vars): string {
    const msg = translations[locale]?.[key] ?? source[key];
    if (msg === undefined) return key;
    if (typeof msg === "string") return formatMessage(msg, locale, vars);
    const count = typeof vars?.count === "number" ? vars.count : 0;
    const rule = new Intl.PluralRules(locale).select(count);
    return formatMessage(msg[rule] ?? msg.other, locale, vars);
  };
}

/** The placeholders a message uses, for checking translations against the source. */
export function placeholders(msg: Message): string[] {
  const texts = typeof msg === "string" ? [msg] : Object.values(msg).filter((v): v is string => typeof v === "string");
  return [...new Set(texts.flatMap((t) => [...t.matchAll(PLACEHOLDER)].map((m) => m[1])))].sort();
}

export interface TranslationReport {
  locale: Locale;
  missing: string[];
  /** Keys whose placeholders differ from English: these would show wrong or missing values. */
  placeholderMismatch: string[];
  /** Keys that do not exist in English (typos or removed keys). */
  unknown: string[];
  coverage: number;
}

export function checkTranslations<K extends string>(source: Messages<K>, locale: Locale, t: Translations<K>): TranslationReport {
  const keys = Object.keys(source) as K[];
  const missing = keys.filter((k) => t[k] === undefined);
  const placeholderMismatch = keys.filter((k) => t[k] !== undefined && placeholders(t[k]!).join() !== placeholders(source[k]).join());
  const unknown = Object.keys(t).filter((k) => !(k in source));
  return { locale, missing, placeholderMismatch, unknown, coverage: keys.length ? (keys.length - missing.length) / keys.length : 1 };
}
