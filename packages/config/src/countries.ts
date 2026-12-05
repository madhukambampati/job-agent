/**
 * Countries the user can pick as a preference, with the currency used there (ISO 4217).
 * Names are not stored here: they come from Intl.DisplayNames in the user's language.
 * This is a starting list; add a country by adding its ISO 3166-1 alpha-2 code and currency.
 */
export interface Country {
  code: string;
  currency: string;
}

export const COUNTRIES: readonly Country[] = [
  { code: "IN", currency: "INR" }, { code: "US", currency: "USD" }, { code: "GB", currency: "GBP" },
  { code: "CA", currency: "CAD" }, { code: "AU", currency: "AUD" }, { code: "NZ", currency: "NZD" },
  { code: "IE", currency: "EUR" }, { code: "DE", currency: "EUR" }, { code: "FR", currency: "EUR" },
  { code: "NL", currency: "EUR" }, { code: "BE", currency: "EUR" }, { code: "ES", currency: "EUR" },
  { code: "IT", currency: "EUR" }, { code: "PT", currency: "EUR" }, { code: "AT", currency: "EUR" },
  { code: "FI", currency: "EUR" }, { code: "CH", currency: "CHF" }, { code: "SE", currency: "SEK" },
  { code: "NO", currency: "NOK" }, { code: "DK", currency: "DKK" }, { code: "PL", currency: "PLN" },
  { code: "CZ", currency: "CZK" }, { code: "SG", currency: "SGD" }, { code: "MY", currency: "MYR" },
  { code: "AE", currency: "AED" }, { code: "SA", currency: "SAR" }, { code: "QA", currency: "QAR" },
  { code: "OM", currency: "OMR" }, { code: "KW", currency: "KWD" }, { code: "BH", currency: "BHD" },
  { code: "JP", currency: "JPY" }, { code: "KR", currency: "KRW" }, { code: "CN", currency: "CNY" },
  { code: "HK", currency: "HKD" }, { code: "PH", currency: "PHP" }, { code: "ID", currency: "IDR" },
  { code: "TH", currency: "THB" }, { code: "VN", currency: "VND" }, { code: "LK", currency: "LKR" },
  { code: "NP", currency: "NPR" }, { code: "BD", currency: "BDT" }, { code: "PK", currency: "PKR" },
  { code: "ZA", currency: "ZAR" }, { code: "NG", currency: "NGN" }, { code: "KE", currency: "KES" },
  { code: "BR", currency: "BRL" }, { code: "MX", currency: "MXN" },
];

export function currencyForCountry(code: string | null | undefined): string | undefined {
  return COUNTRIES.find((c) => c.code === code)?.currency;
}

/** Countries sorted by their name in the given language. */
export function countryOptions(locale: string): { code: string; name: string }[] {
  const names = new Intl.DisplayNames([locale], { type: "region" });
  return COUNTRIES.map((c) => ({ code: c.code, name: names.of(c.code) ?? c.code })).sort((a, b) => a.name.localeCompare(b.name, locale));
}
