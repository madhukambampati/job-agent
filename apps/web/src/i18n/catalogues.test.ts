import { describe, expect, it } from "vitest";
import { checkTranslations, LOCALES } from "@platform/i18n";
import { en } from "./en";
import { hi } from "./hi";
import { te } from "./te";
import { translate } from "./index";

describe("translation catalogues", () => {
  for (const [locale, messages] of [["te", te], ["hi", hi]] as const) {
    it(`${locale} covers every English key with matching placeholders`, () => {
      const report = checkTranslations(en, locale, messages);
      expect(report.missing).toEqual([]);
      expect(report.placeholderMismatch).toEqual([]);
      expect(report.unknown).toEqual([]);
    });
  }

  it("is honest that the drafts are unreviewed", () => {
    expect(LOCALES.filter((l) => !l.reviewed).map((l) => l.code)).toEqual(["te", "hi"]);
  });

  it("renders plural and interpolated messages in each language", () => {
    expect(translate("en", "home.found", { count: 1 })).toBe("1 tool found");
    expect(translate("en", "home.found", { count: 3 })).toBe("3 tools found");
    expect(translate("te", "home.found", { count: 3 })).toBe("3 టూల్స్ దొరికాయి");
    expect(translate("hi", "nav.home", { name: "Toolkit" })).toBe("Toolkit होम");
  });
});
