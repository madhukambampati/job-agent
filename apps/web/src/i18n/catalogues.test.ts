import { describe, expect, it } from "vitest";
import { checkTranslations, LOCALES } from "@platform/i18n";
import { en } from "./en";
import { hi } from "./hi";
import { te } from "./te";
import { es } from "./es";
import { ar } from "./ar";
import { isLoaded, loadLocale, translate } from "./index";

describe("translation catalogues", () => {
  for (const [locale, messages] of [["te", te], ["hi", hi], ["es", es], ["ar", ar]] as const) {
    it(`${locale} covers every English key with matching placeholders`, () => {
      const report = checkTranslations(en, locale, messages);
      expect(report.missing).toEqual([]);
      expect(report.placeholderMismatch).toEqual([]);
      expect(report.unknown).toEqual([]);
    });
  }

  it("is honest that the drafts are unreviewed, and marks Arabic right to left", () => {
    expect(LOCALES.filter((l) => !l.reviewed).map((l) => l.code)).toEqual(["te", "hi", "es", "ar"]);
    expect(LOCALES.filter((l) => l.dir === "rtl").map((l) => l.code)).toEqual(["ar"]);
  });

  it("falls back to English until a language is loaded, then uses it", async () => {
    expect(isLoaded("es")).toBe(false);
    expect(translate("es", "nav.settings")).toBe("Settings");
    await loadLocale("es");
    expect(isLoaded("es")).toBe(true);
    expect(translate("es", "nav.settings")).toBe("Ajustes");
  });

  it("renders plural and interpolated messages in each language", async () => {
    await Promise.all((["te", "hi", "ar"] as const).map(loadLocale));
    expect(translate("en", "home.found", { count: 1 })).toBe("1 tool found");
    expect(translate("en", "home.found", { count: 3 })).toBe("3 tools found");
    expect(translate("te", "home.found", { count: 3 })).toBe("3 టూల్స్ దొరికాయి");
    expect(translate("hi", "nav.home", { name: "Toolkit" })).toBe("Toolkit होम");
    expect(translate("ar", "home.found", { count: 2 })).toBe("عُثر على أداتين");
    expect(translate("ar", "home.found", { count: 5 })).toBe("عُثر على 5 أدوات");
  });

  it("localizes the abuse link and identifies the English reporting page", async () => {
    expect(translate("en", "footer.reportAbuse")).toBe("Report abuse");
    for (const [locale, hint] of [["te", "ఆంగ్లంలో"], ["hi", "अंग्रेज़ी में"], ["es", "en inglés"], ["ar", "بالإنجليزية"]] as const) {
      await loadLocale(locale);
      const label = translate(locale, "footer.reportAbuse");
      expect(label).not.toContain("Report abuse");
      expect(label).toContain(hint);
    }
  });

  it("uses the selected brand in restore, offline and account guidance", async () => {
    const name = "Example $& Studio";
    for (const locale of ["en", "es", "hi", "te", "ar"] as const) {
      await loadLocale(locale);
      for (const key of ["restore.approval", "offline.intro", "help.account.answer"] as const) {
        expect(translate(locale, key, { name })).toContain(name);
      }
    }
  });
});
