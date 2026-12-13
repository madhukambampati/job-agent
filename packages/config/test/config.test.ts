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
    expect(brandFromEnv({})).toMatchObject({ name: "Toolkit", temporaryName: true, customTagline: false, supportUrl: "https://buymeacoffee.com/madhubabu" });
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
  it("uses the approved X profile and rejects unsafe or misleading overrides", () => {
    const approved = "https://x.com/madhubabukm";
    expect(brandFromEnv().ownerXUrl).toBe(approved);
    expect(brandFromEnv({ VITE_OWNER_X_URL: "https://x.com/toolkit_test/" }).ownerXUrl).toBe("https://x.com/toolkit_test");
    for (const url of ["javascript:alert(1)", "http://x.com/owner", "https://x.com.evil.example/owner", "https://owner@x.com/profile", "https://x.com/profile?tracking=1", "https://x.com/messages/compose", "https://x.com:8443/owner"]) {
      expect(brandFromEnv({ VITE_OWNER_X_URL: url }).ownerXUrl).toBe(approved);
    }
  });

});

it("uses only the explicit public contact mailbox, never sponsorship data", () => {
  expect(brandFromEnv({ VITE_BUSINESS_CONTACT: "sponsor@example.org" }).supportEmail).toBe("");
  expect(brandFromEnv({ VITE_SUPPORT_EMAIL: " contact+reports@example.org " }).supportEmail).toBe("contact+reports@example.org");
  for (const v of ["mailto:me@example.org","x@example.org?bcc=a@evil.org","x%0d%0a@example.org","x@example.org\n","x..x@example.org","x@-bad.org","a@example.org,z@example.org","a@localhost"]) {
    expect(brandFromEnv({ VITE_SUPPORT_EMAIL: v }).supportEmail).toBe("");
  }
});
