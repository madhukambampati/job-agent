import { describe, expect, it } from "vitest";
import {
  careersCountryFor, classifySponsorship, dedupe, extractRequirements, honestyReport, matchesCountry, maxPostedSalary,
  newSkillClaims, passesSponsorFilter, PIPELINE, scoreJob, tailorResume, validateListing, type RawListing,
} from "../src";

const listing = (o: Partial<RawListing> = {}): RawListing => ({
  id: "a", source: "Greenhouse", title: "SDET", company: "Acme", location: "Toronto, Canada", workplace: "remote",
  salaryMin: 0, salaryMax: 0, posted: "2026-11-01", url: "https://example.com/a", summary: "Test things.",
  required: ["Playwright", "TypeScript"], niceToHave: ["CI/CD"], autofill: false, ...o,
});

const RESUME = `Sam Lee — SDET, Toronto, ON
Summary: Test engineer with 6 years of automation.
Experience
SDET, Example Co (2020–present). Built Playwright suites in TypeScript covering 400 checks.
Set up GitHub Actions pipelines for every pull request.
Skills: Playwright, TypeScript, Java`;
const resume = { fileName: "r.txt", pages: 1, text: RESUME };
const prefs = { role: "", location: "", remote: "any" as const, minSalary: 0 };

describe("sponsorship classifier", () => {
  it.each([
    ["We are unable to sponsor visas for this role.", "unavailable"],
    ["Candidates must be authorized to work in the US without sponsorship.", "unavailable"],
    ["No visa sponsorship is available.", "unavailable"],
    ["US citizens only due to contract requirements.", "unavailable"],
    ["Visa sponsorship is available for this position.", "available"],
    ["We offer H-1B visa sponsorship and relocation.", "available"],
    ["Sponsorship may be considered for exceptional candidates.", "conditional"],
    ["Sponsorship is decided case-by-case.", "conditional"],
  ])("%s → %s", (text, status) => {
    const r = classifySponsorship(text);
    expect(r.status).toBe(status);
    expect(r.quote).toBe(text);
  });

  it("relocation alone is not sponsorship, and silence is unknown", () => {
    expect(classifySponsorship("Relocation package available. Great benefits.")).toEqual({ status: "unknown", quote: null });
    expect(classifySponsorship("")).toEqual({ status: "unknown", quote: null });
  });

  it("quotes the most restrictive statement when a posting says both", () => {
    const r = classifySponsorship("Relocation support provided. Visa sponsorship is available for senior roles only.\nWe cannot sponsor for this team.");
    expect(r.status).toBe("unavailable");
    expect(r.quote).toBe("We cannot sponsor for this team.");
  });

  it("filters", () => {
    expect(passesSponsorFilter("unknown", "hide-unavailable")).toBe(true);
    expect(passesSponsorFilter("unavailable", "hide-unavailable")).toBe(false);
    expect(passesSponsorFilter("unknown", "offered")).toBe(false);
    expect(passesSponsorFilter("conditional", "offered")).toBe(true);
    expect(passesSponsorFilter("unavailable", "any")).toBe(true);
  });
});

describe("matching", () => {
  it("dedupes across portals, prefers the ATS link, and keeps sponsorship evidence from either post", () => {
    const { jobs, duplicates } = dedupe([
      listing({ id: "li", source: "LinkedIn", url: "https://example.com/li" }),
      listing({ id: "gh", source: "Greenhouse", url: "https://example.com/gh", description: "We will sponsor visas." }),
    ]);
    expect(duplicates).toBe(1);
    expect(jobs[0].primaryUrl).toBe("https://example.com/gh");
    expect(jobs[0].sponsorship.status).toBe("available");
  });

  it("scores only from résumé evidence and lists what is missing", () => {
    const [job] = dedupe([listing({ required: ["Playwright", "Kubernetes"] })]).jobs;
    const fit = scoreJob(job, resume, prefs)!;
    expect(fit.missing).toEqual(["Kubernetes"]);
    expect(fit.evidence[0].quote).toMatch(/Playwright suites/);
    expect(fit.score).toBeGreaterThan(30);
    expect(fit.score).toBeLessThan(70);
    expect(scoreJob(job, null, prefs)).toBeNull();
  });

  it("country filter and link to the site country", () => {
    const [job] = dedupe([listing({ workplace: "onsite" })]).jobs;
    expect(matchesCountry(job, "Canada")).toBe(true);
    expect(matchesCountry(job, "UK")).toBe(false);
    expect(careersCountryFor("GB")).toBe("UK");
    expect(careersCountryFor("ca")).toBe("Canada");
    expect(careersCountryFor("DE")).toBe("");
    expect(careersCountryFor("")).toBe("");
  });
});

describe("tailoring and the honesty guard", () => {
  it("a tailored résumé contains only lines from the original", () => {
    const [job] = dedupe([listing()]).jobs;
    const out = tailorResume(resume, job);
    const src = RESUME.replace(/\s+/g, " ");
    for (const line of out.split("\n").map((l) => l.replace(/^• /, "").trim()).filter((l) => l && !/^[A-Z]+$/.test(l))) {
      expect(src).toContain(line);
    }
    expect(honestyReport(out, RESUME, job.required)).toEqual([]);
  });

  it("flags new skills and new numbers", () => {
    expect(newSkillClaims("Expert in Kubernetes and Playwright", RESUME, ["Kubernetes", "Playwright"])).toEqual(["Kubernetes"]);
    const r = honestyReport("Built Playwright suites in TypeScript covering 900 checks across 12 teams.", RESUME, []);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatch(/number your résumé doesn't/);
  });
});

describe("requirements and pay", () => {
  it("reads must-have and nice-to-have bullets, skipping duties and benefits", () => {
    const reqs = extractRequirements(`About us\n- We are great\nWhat you'll do\n- Write tests\nRequirements\n- 3+ years of TypeScript\n- Playwright\nNice to have\n- Go\nBenefits\n- Free lunch`);
    expect(reqs).toEqual([
      { text: "3+ years of TypeScript", mustHave: true },
      { text: "Playwright", mustHave: true },
      { text: "Go", mustHave: false },
    ]);
  });
  it("falls back to sentences", () => {
    expect(extractRequirements("You need 5 years of Java. Free snacks.")).toEqual([{ text: "You need 5 years of Java.", mustHave: true }]);
  });
  it("max salary", () => {
    expect(maxPostedSalary("$120k–$150k")).toBe(150000);
    expect(maxPostedSalary("$40/hour")).toBeNull();
    expect(maxPostedSalary(undefined)).toBeNull();
  });
});

describe("pipeline scaffold", () => {
  it("is off and has no cleared sources", () => {
    expect(PIPELINE.enabled).toBe(false);
    expect(PIPELINE.sources).toHaveLength(0);
  });
  it("validates records strictly", () => {
    const ok = { ...listing(), autofill: true };
    const v = validateListing(ok)!;
    expect(v.live).toBe(true);
    expect(v.autofill).toBe(false);
    expect(validateListing({ ...ok, url: "http://insecure.example" })).toBeNull();
    expect(validateListing({ ...ok, posted: "yesterday" })).toBeNull();
    expect(validateListing({ ...ok, source: "Unknown" })).toBeNull();
    expect(validateListing({ ...ok, required: "Playwright" })).toBeNull();
    expect(validateListing(null)).toBeNull();
  });
});
