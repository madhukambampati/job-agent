import { useCallback, useEffect, useSyncExternalStore } from "react";
import { createTranslator, type Locale, type Translations } from "@platform/i18n";
import { useLocale } from "@platform/i18n/react";
import { en, type MessageKey } from "./en";
import type { SourceMessages } from "@platform/i18n/react";

export type { MessageKey };

/**
 * English is built in and is the fallback for every missing key. Other languages are separate
 * chunks, loaded only when chosen (D-114), so English readers download none of them.
 */
const loaders: Record<Exclude<Locale, "en">, () => Promise<Translations<MessageKey>>> = {
  te: () => import("./te").then((m) => m.te),
  hi: () => import("./hi").then((m) => m.hi),
  es: () => import("./es").then((m) => m.es),
  ar: () => import("./ar").then((m) => m.ar),
};
const loaded: Partial<Record<Locale, Translations<MessageKey>>> = {};
const content: Partial<Record<Locale, SourceMessages>> = {};
const contentLoaders = {
  te: () => import("./content/te.json"), hi: () => import("./content/hi.json"),
  es: () => import("./content/es.json"), ar: () => import("./content/ar.json"),
};
const emptyContent: SourceMessages = {};
const pending = new Map<Locale, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

export const translate = createTranslator<MessageKey>(en, loaded);

export const isLoaded = (l: Locale) => l === "en" || l in loaded;

/** Loads a language's messages once. A failed load (offline before it was cached) leaves English in place. */
export function loadLocale(l: Locale): Promise<void> {
  if (isLoaded(l)) return Promise.resolve();
  let p = pending.get(l);
  if (!p) {
    const code = l as Exclude<Locale, "en">;
    p = Promise.all([loaders[code](), contentLoaders[code]()])
      .then(([m, c]) => { loaded[l] = m; content[l] = c.default; version++; listeners.forEach((f) => f()); })
      .catch(() => { pending.delete(l); });
    pending.set(l, p);
  }
  return p;
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** `const t = useT(); t("home.searchLabel")` */
export function useT() {
  const { locale } = useLocale();
  const v = useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => { void loadLocale(locale); }, [locale]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- v re-binds t when a catalogue arrives
  return useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars), [locale, v]);
}

/** Tool source phrases share the shell's locale, loading, offline behavior and render notification. */
export function useContentMessages() {
  const { locale } = useLocale();
  useSyncExternalStore(subscribe, () => version, () => version);
  useEffect(() => { void loadLocale(locale); }, [locale]);
  return content[locale] ?? emptyContent;
}

/** Translate outside React (e.g. confirm dialogs), using the current <html lang>. */
export function tNow(key: MessageKey, vars?: Record<string, string | number>) {
  const lang = (typeof document !== "undefined" ? document.documentElement.lang : "en") as Locale;
  return translate(isLoaded(lang) ? lang : "en", key, vars);
}

export { useLocale };
