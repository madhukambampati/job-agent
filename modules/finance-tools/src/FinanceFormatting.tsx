import { useToolText } from "@platform/ui";
import { createContext, useContext, useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { inputClass, NumberField as BaseNumberField } from "@platform/ui";
import { canonicalLocaleNumber, currencyDigits, formatAmount, formatDecimalInput, indianUnits, parseCanonicalNumber, parseLocaleNumber } from "./format";

interface Display { locale: string; currency: string; grouping: "locale" | "indian"; setCurrency: (v: string) => void; setGrouping: (v: "locale" | "indian") => void }
const Context = createContext<Display>({ locale: "en", currency: "", grouping: "locale", setCurrency: () => {}, setGrouping: () => {} });

export function FinanceProvider({ locale, defaultCurrency, children }: { locale: string; defaultCurrency?: string; children: ReactNode }) {
  const [currency, setCurrency] = useState(defaultCurrency ?? ""), [grouping, setGrouping] = useState<Display["grouping"]>(defaultCurrency === "INR" ? "indian" : "locale");
  const value = useMemo(() => ({ locale, currency, grouping, setCurrency, setGrouping }), [locale, currency, grouping]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useFinanceFormatting() {
  const display = useContext(Context), locale = display.grouping === "indian" ? "en-IN" : display.locale === "ar" ? "ar-u-nu-arab" : display.locale;
  return {
    ...display, formatLocale: locale, digits: currencyDigits(display.currency || undefined),
    number: (n: number) => new Intl.NumberFormat(locale, { maximumSignificantDigits: 21 }).format(n),
    money: (n: number | string) => `${formatAmount(n, locale, display.currency || undefined)}${display.grouping === "indian" && indianUnits(n) ? ` · ≈${indianUnits(n)}` : ""}`,
    validNumber: (raw: string, options: { min?: number; max?: number; integer?: boolean } = {}) => {
      const n = parseCanonicalNumber(raw);
      return n === null || options.min !== undefined && n < options.min || options.max !== undefined && n > options.max || options.integer && !Number.isInteger(n) ? null : n;
    },
  };
}

export function FinanceOptions({ onCurrencyChange }: { onCurrencyChange?: (value: string) => void } = {}) {
  const tx = useToolText();
  const f = useFinanceFormatting();
  const currencies = (Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.("currency") ?? ["AED", "AUD", "CAD", "EUR", "GBP", "INR", "JPY", "KWD", "SAR", "USD"];
  return <section aria-label={tx("Financial display settings")} className="space-y-2 rounded-xl border bg-card p-3">
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm">{tx("Display currency")}<select className={inputClass} value={f.currency} onChange={e => (onCurrencyChange ?? f.setCurrency)(e.target.value)}><option value="">{tx("Amount only (no currency)")}</option>{currencies.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
      <label className="text-sm">{tx("Number format")}<select className={inputClass} value={f.grouping} onChange={e => f.setGrouping(e.target.value as Display["grouping"])}><option value="locale">{tx("Interface language format")}</option><option value="indian">{tx("Indian grouping (lakh / crore)")}</option></select></label>
    </div>
    <p className="text-xs text-muted-foreground">{tx("Currency is independent of language and does not convert values or choose tax rules. Input example: {example}. Formatting applies when you leave a number field. Calculated payments and budget lines round to the selected currency’s smallest unit.", { example: f.number(123456.78) })}</p>
  </section>;
}

export function FinanceNumberField(props: ComponentProps<typeof BaseNumberField>) {
  const f = useFinanceFormatting();
  const [draft, setDraft] = useState<{ raw: string; value: string; locale: string } | null>(null);
  const editing = draft?.value === props.value && draft.locale === f.formatLocale;
  const shown = editing ? draft!.raw : formatDecimalInput(props.value, f.formatLocale);
  return <BaseNumberField {...props} value={shown} parseValue={raw => !editing && props.value.trim() && parseCanonicalNumber(props.value) === null ? null : parseLocaleNumber(raw, f.formatLocale)} onChange={raw => {
    const value = canonicalLocaleNumber(raw, f.formatLocale) ?? raw;
    setDraft({ raw, value, locale: f.formatLocale }); props.onChange(value);
  }} onBlur={() => { setDraft(null); props.onBlur?.(); }} />;
}
