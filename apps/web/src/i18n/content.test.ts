import { describe, expect, it } from "vitest";
import { checkTranslations, type Locale } from "@platform/i18n";
import rows from "../../../../scripts/i18n/tool-phrases.json";
import te from "./content/te.json";
import hi from "./content/hi.json";
import es from "./content/es.json";
import ar from "./content/ar.json";

describe("explicit tool source catalogues", () => {
  const source = Object.fromEntries(rows.map(row => [row[0]!, row[0]!]));
  for (const [locale, dictionary] of Object.entries({ te, hi, es, ar })) it(`${locale} has every declared phrase and matching placeholders`, () => {
    expect(new Set(rows.map(row => row[0])).size).toBe(rows.length);
    expect(checkTranslations(source, locale as Locale, dictionary)).toEqual({ locale, missing: [], placeholderMismatch: [], unknown: [], coverage: 1 });
    expect(dictionary).toEqual(Object.fromEntries(rows.map(row => [row[0], row[["te", "hi", "es", "ar"].indexOf(locale) + 1]])));
  });
  it("keeps file-name variables as placeholders rather than translating private strings", () => {
    for (const dictionary of [te, hi, es, ar]) {
      expect(dictionary["{name} is not a PDF."]).toContain("{name}");
      expect(dictionary["Result: {name}"]).toContain("{name}");
    }
  });
});

it("covers every registered tool and shortcut title in every content locale", async () => {
  const { registry } = await import("../lib/registry");
  const active = registry.filter(tool => tool.status === "available");
  for (const map of [te,hi,es,ar]) {
    const titles: Record<string, string> = map;
    expect(active.filter(tool => !titles[tool.name]?.trim()).map(tool => tool.route)).toEqual([]);
  }
});
