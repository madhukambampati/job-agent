import { describe, expect, it } from "vitest";
import { COUNTRY_GUIDES, filterGuide } from "../src/countries";
import { TOPICS } from "../src/directory";

const guides = Object.values(COUNTRY_GUIDES);

describe("country guides", () => {
  it.each(guides.map((g) => [g.name, g] as const))("%s: every entry is complete, official and checked", (_, g) => {
    const ids = new Set<string>();
    for (const r of g.resources) {
      expect(ids.has(r.id), r.id).toBe(false);
      ids.add(r.id);
      expect(r.url).toMatch(/^https:\/\//);
      expect(Object.keys(g.regions)).toContain(r.region);
      expect(Object.keys(TOPICS)).toContain(r.topic);
      expect(["government", "non-profit"]).toContain(r.operator);
      expect(r.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.summary.length).toBeGreaterThan(40);
    }
    expect(g.jobBoard.url).toMatch(/^https:\/\//);
    expect(g.regions.all).toBeTruthy();
  });

  it("uses the addresses pages moved to, not the old ones", () => {
    const urls = guides.flatMap((g) => g.resources.map((r) => r.url)).join(" ");
    expect(urls).not.toContain("actionfraud.police.uk");
    expect(urls).not.toContain("/government/publications/how-to-rent");
    expect(urls).not.toContain("visa-holders-and-migrants");
  });

  it("filters by region, keeping country-wide entries, and by topic and text", () => {
    const au = COUNTRY_GUIDES.AU;
    const nsw = filterGuide(au, "NSW", "housing");
    expect(nsw.map((r) => r.id)).toEqual(["au-nsw-renting"]);
    expect(filterGuide(au, "VIC", "all").some((r) => r.id === "au-nsw-renting")).toBe(false);
    expect(filterGuide(au, "VIC", "all").some((r) => r.region === "all")).toBe(true);
    expect(filterGuide(COUNTRY_GUIDES.UK, "all", "all", "evisa").map((r) => r.id)).toContain("uk-evisa");
  });

  it("doesn't tell UK renters they can't use their documents (QA audit, GOV.UK prove-right-to-rent)", () => {
    const g = COUNTRY_GUIDES.UK;
    expect(g.housingNote).not.toMatch(/not your passport/i);
    expect(g.housingNote).toMatch(/share code or your original immigration documents/);
    expect(g.resources.find((r) => r.id === "uk-right-to-rent")?.url).toBe("https://www.gov.uk/prove-right-to-rent");
  });
});
