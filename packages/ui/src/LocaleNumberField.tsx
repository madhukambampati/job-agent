import { useState, type ReactNode } from "react";
import { useLocale } from "@platform/i18n/react";
import { canonicalLocaleNumber, formatDecimalInput } from "@platform/i18n/numbers";
import { Field, inputClass } from "./index";

/** Visible draft and canonical value are separate, including across interface-language changes. */
export function LocaleNumberField({ locale, value, onChange, label, error, hint, className, formatValue = formatDecimalInput }: {
  locale?: string; value: string; onChange: (v: string) => void; label: ReactNode; error?: string; hint?: ReactNode; className?: string;
  formatValue?: (value: string, locale: string) => string;
}) {
  const current = useLocale().locale, language = locale ?? current;
  const [draft, setDraft] = useState<{ raw: string; value: string; locale: string } | null>(null);
  const editing = draft?.value === value && draft.locale === language;
  return <Field label={label} error={error} hint={hint} className={className}>{p => <input {...p} dir="ltr" inputMode="decimal" autoComplete="off" value={editing ? draft!.raw : formatValue(value, language)} onChange={e => {
    const raw = e.target.value, canonical = canonicalLocaleNumber(raw, language) ?? raw;
    setDraft({ raw, value: canonical, locale: language }); onChange(canonical);
  }} onBlur={() => setDraft(null)} className={inputClass} />}</Field>;
}
