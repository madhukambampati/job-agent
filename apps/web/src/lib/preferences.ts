import { COUNTRIES, currencyForCountry } from "@platform/config";
import { usePreference } from "@platform/ui";

const CODES = ["", ...COUNTRIES.map((c) => c.code)] as const;

/** The user's chosen country ("" = not set). A plain preference: never detected, never sent anywhere. */
export function useCountry() {
  return usePreference<string>("ui.country", "", CODES);
}

export function useDefaultCurrency(): string | undefined {
  const [country] = useCountry();
  return currencyForCountry(country);
}
