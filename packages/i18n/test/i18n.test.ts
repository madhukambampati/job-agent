import { describe, expect, it } from "vitest";
import { checkTranslations, createTranslator, formatMessage, matchLocale, placeholders, type Messages } from "../src";

const en = {
  hello: "Hello, {name}",
  tools: { one: "{count} tool", other: "{count} tools" },
  only: "English only",
} satisfies Messages;

const t = createTranslator<keyof typeof en>(en, {
  hi: { hello: "नमस्ते, {name}", tools: { one: "{count} टूल", other: "{count} टूल" } },
  te: { hello: "నమస్కారం, {name}" },
});

describe("translate", () => {
  it("keeps fractional numeric limits and user variables intact", () => {
    expect(formatMessage("Mínimo {min}: {name}", "es", { min: 0.000000123456, name: "<b>Invoice {min}</b>" })).toBe("Mínimo 0,000000123456: <b>Invoice {min}</b>");
    expect(formatMessage("{count} pages", "hi", { count: 123456 })).toBe("1,23,456 pages");
  });
  it("uses the translation and fills placeholders", () => {
    expect(t("en", "hello", { name: "Asha" })).toBe("Hello, Asha");
    expect(t("hi", "hello", { name: "Asha" })).toBe("नमस्ते, Asha");
  });

  it("falls back to English for a missing key", () => {
    expect(t("te", "only")).toBe("English only");
  });

  it("chooses plural forms and formats numbers for the locale", () => {
    expect(t("en", "tools", { count: 1 })).toBe("1 tool");
    expect(t("en", "tools", { count: 1234 })).toBe("1,234 tools");
    expect(t("hi", "tools", { count: 100000 })).toBe("1,00,000 टूल");
    expect(t("te", "tools", { count: 2 })).toBe("2 tools");
  });

  it("leaves an unknown placeholder visible rather than blank", () => {
    expect(t("en", "hello")).toBe("Hello, {name}");
  });
});

describe("matchLocale", () => {
  it("matches by base language and defaults to English", () => {
    expect(matchLocale(["te-IN", "en-US"])).toBe("te");
    expect(matchLocale(["fr-FR", "hi"])).toBe("hi");
    expect(matchLocale(["fr-FR"])).toBe("en");
    expect(matchLocale([])).toBe("en");
  });
});

describe("checkTranslations", () => {
  it("reports missing keys, placeholder mismatches and unknown keys", () => {
    const report = checkTranslations(en, "te", { hello: "నమస్కారం", nope: "x" } as never);
    expect(report.missing).toEqual(["tools", "only"]);
    expect(report.placeholderMismatch).toEqual(["hello"]);
    expect(report.unknown).toEqual(["nope"]);
    expect(report.coverage).toBeCloseTo(1 / 3);
    expect(placeholders(en.tools)).toEqual(["count"]);
  });
});
