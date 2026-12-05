import { createTranslator, type Locale } from "@platform/i18n";
import { useLocale, useTranslator } from "@platform/i18n/react";
import { en, type MessageKey } from "./en";
import { hi } from "./hi";
import { te } from "./te";

export type { MessageKey };
export const catalogues = { en, te, hi } as const;
export const translate = createTranslator<MessageKey>(en, { te, hi });

/** `const t = useT(); t("home.searchLabel")` */
export function useT() {
  return useTranslator(translate);
}

/** Translate outside React (e.g. confirm dialogs), using the current <html lang>. */
export function tNow(key: MessageKey, vars?: Record<string, string | number>) {
  const lang = (typeof document !== "undefined" ? document.documentElement.lang : "en") as Locale;
  return translate(lang in catalogues ? lang : "en", key, vars);
}

export { useLocale };
