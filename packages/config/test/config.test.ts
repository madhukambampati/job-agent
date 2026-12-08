import { describe, expect, it } from "vitest";
import { brandFromEnv, COUNTRIES, countryOptions, currencyForCountry } from "../src";

describe("countries", () => {
  it("has unique ISO codes and valid currency codes", () => {
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    const supported = new Set(Intl.supportedValuesOf("currency"));
    for (const c of COUNTRIES) {
      expect(c.code).toMatch(/^[A-Z]{2}$/);
      expect(supported.has(c.currency), `${c.code} → ${c.currency}`).toBe(true);
    }
  });

  it("maps a country to its currency", () => {
    expect(currencyForCountry("IN")).toBe("INR");
    expect(currencyForCountry("DE")).toBe("EUR");
    expect(currencyForCountry("")).toBeUndefined();
    expect(currencyForCountry("XX")).toBeUndefined();
  });

  it("names and sorts countries in the user's language", () => {
    const en = countryOptions("en");
    expect(en.find((c) => c.code === "IN")?.name).toBe("India");
    expect(en.map((c) => c.name)).toEqual([...en.map((c) => c.name)].sort((a, b) => a.localeCompare(b, "en")));
    expect(countryOptions("hi").find((c) => c.code === "IN")?.name).toBe("भारत");
  });
});

describe("brand", () => {
  it("uses a placeholder name until one is configured", () => {
    expect(brandFromEnv({})).toMatchObject({ name: "Toolkit", temporaryName: true, customTagline: false });
    expect(brandFromEnv({ VITE_BRAND_NAME: "Acme", VITE_BRAND_TAGLINE: "Hi" })).toMatchObject({ name: "Acme", temporaryName: false, tagline: "Hi", customTagline: true });
  });

  it("shows feedback and sponsorship contacts only when the owner sets valid ones", () => {
    expect(brandFromEnv({})).toMatchObject({ feedbackUrl: "", businessContact: null });
    expect(brandFromEnv({ VITE_FEEDBACK_URL: "https://example.org/feedback" }).feedbackUrl).toBe("https://example.org/feedback");
    expect(brandFromEnv({ VITE_FEEDBACK_URL: "http://example.org" }).feedbackUrl).toBe("");
    expect(brandFromEnv({ VITE_FEEDBACK_URL: "javascript:alert(1)" }).feedbackUrl).toBe("");
    expect(brandFromEnv({ VITE_BUSINESS_CONTACT: " partners@example.org " }).businessContact).toEqual({ kind: "email", value: "partners@example.org" });
    expect(brandFromEnv({ VITE_BUSINESS_CONTACT: "https://example.org/sponsor" }).businessContact).toEqual({ kind: "url", value: "https://example.org/sponsor" });
    expect(brandFromEnv({ VITE_BUSINESS_CONTACT: "not a contact" }).businessContact).toBeNull();
  });
});
