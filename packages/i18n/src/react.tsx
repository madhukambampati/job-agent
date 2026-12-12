import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LOCALE, formatMessage, isLocale, LOCALES, matchLocale, type Locale, type Vars } from "./index";

export const LOCALE_STORAGE_KEY = "ui.locale";

interface Ctx {
  locale: Locale;
  setLocale: (l: Locale) => void;
}

const LocaleContext = createContext<Ctx>({ locale: DEFAULT_LOCALE, setLocale: () => {} });

/** The language the site will start in: the saved choice, else the browser's preference. */
export function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(saved)) return saved;
  } catch {
    /* storage unavailable */
  }
  return typeof navigator === "undefined" ? DEFAULT_LOCALE : matchLocale(navigator.languages ?? [navigator.language]);
}

/** Holds the interface language, keeps <html lang dir> in step, and remembers an explicit choice. */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);
  // Layout effect: <html lang> must be right before the first paint. Fonts are chosen by language,
  // so a paint with the wrong lang can download a font the page doesn't need.
  useLayoutEffect(() => {
    const info = LOCALES.find((l) => l.code === locale)!;
    document.documentElement.lang = locale;
    document.documentElement.dir = info.dir;
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, l);
    } catch {
      /* preference only */
    }
  }, []);
  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

/** Binds a translator to the current locale: `const t = useTranslator(translate); t("key", vars)`. */
export function useTranslator<K extends string>(translate: (locale: Locale, key: K, vars?: Vars) => string) {
  const { locale } = useLocale();
  return useCallback((key: K, vars?: Vars) => translate(locale, key, vars), [translate, locale]);
}

/** Explicit interface source text only. Never pass file contents, names or user-written copy. */
export type SourceMessages = Readonly<Record<string, string>>;
const SourceContext = createContext<SourceMessages>({});

/** Uses the same locale provider as the shell; the host loads only the chosen language. */
export function SourceTextProvider({ messages, children }: { messages: SourceMessages; children: ReactNode }) {
  return <SourceContext.Provider value={messages}>{children}</SourceContext.Provider>;
}

export function useSourceText() {
  const { locale } = useLocale(), messages = useContext(SourceContext);
  return useCallback((source: string, vars?: Vars) => formatMessage(Object.hasOwn(messages, source) ? messages[source]! : source, locale, vars), [locale, messages]);
}

/** Static paragraphs can mark an untranslated fallback accurately without forcing an RTL tool LTR. */
export function SourceText({ text, vars }: { text: string; vars?: Vars }) {
  const { locale } = useLocale(), messages = useContext(SourceContext);
  const translated = Object.hasOwn(messages, text) ? messages[text] : undefined;
  return <span lang={translated || locale === "en" ? undefined : "en"} dir={translated || locale === "en" ? undefined : "ltr"}>{formatMessage(translated ?? text, locale, vars)}</span>;
}
