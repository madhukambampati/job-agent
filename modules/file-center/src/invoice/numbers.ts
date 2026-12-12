import { canonicalLocaleNumber, formatDecimalInput } from "@platform/i18n/numbers";

/** Existing files store English grouped/canonical decimals; presentation never reinterprets their locale. */
export function displayInvoiceNumber(value: string, locale: string): string {
  const canonical = /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(value) ? value.replace(/,/g, "") : value;
  return formatDecimalInput(canonical, locale);
}

/** Exact decimal strings remain strings. Invalid grouping remains invalid instead of deleting characters. */
export const invoiceNumberInput = canonicalLocaleNumber;
