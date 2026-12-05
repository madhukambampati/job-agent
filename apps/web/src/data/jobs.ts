import type { RawListing } from "@platform/career-kit";

export type { RawListing } from "@platform/career-kit";

// FICTIONAL SAMPLE LISTINGS. These are not real jobs. Every company below is invented,
// every URL points at example.com, and the UI labels them as samples. They exist so people
// can try résumé matching before live data is available. Off by default (store.includeSamples).
// Two entries share a company and title on purpose, to exercise cross-portal dedupe.
const sample = (l: Omit<RawListing, "url" | "autofill" | "company"> & { company: string }): RawListing => ({
  ...l,
  company: `${l.company} (fictional sample)`,
  url: `https://example.com/sample-jobs/${l.id}`,
  autofill: false,
});

export const listings: RawListing[] = [
  sample({ id: "sample-maplewave-sdet", source: "Greenhouse", title: "Software Development Engineer in Test", company: "Maplewave",
    location: "Toronto, Canada", workplace: "remote", salaryMin: 0, salaryMax: 0, posted: "2026-11-28",
    summary: "Fictional sample. Build automated UI and API tests for a web product.",
    required: ["Playwright", "API testing", "TypeScript"], niceToHave: ["CI/CD"] }),
  sample({ id: "sample-maplewave-sdet-dup", source: "Lever", title: "Software Development Engineer in Test", company: "Maplewave",
    location: "Toronto, Canada", workplace: "remote", salaryMin: 0, salaryMax: 0, posted: "2026-11-27",
    summary: "Fictional sample. Build automated UI and API tests for a web product.",
    required: ["Playwright", "API testing", "TypeScript"], niceToHave: ["CI/CD"] }),
  sample({ id: "sample-northpine-qa", source: "Ashby", title: "QA Automation Engineer", company: "Northpine",
    location: "London, United Kingdom", workplace: "hybrid", salaryMin: 0, salaryMax: 0, posted: "2026-11-26",
    summary: "Fictional sample. Own regression suites and test infrastructure.",
    required: ["Selenium", "Java", "CI/CD"], niceToHave: ["Docker"] }),
  sample({ id: "sample-aurora-fe", source: "Greenhouse", title: "Frontend Engineer", company: "Aurora Labs",
    location: "Bengaluru, India", workplace: "onsite", salaryMin: 0, salaryMax: 0, posted: "2026-11-25",
    summary: "Fictional sample. Build accessible React interfaces.",
    required: ["React", "TypeScript", "accessibility"], niceToHave: ["design systems"] }),
  sample({ id: "sample-quillmind-designer", source: "Workday", title: "Product Designer", company: "Quillmind",
    location: "Remote (Canada)", workplace: "remote", salaryMin: 0, salaryMax: 0, posted: "2026-11-24",
    summary: "Fictional sample. Design workflows for a writing product.",
    required: ["Figma", "prototyping", "user research"], niceToHave: ["motion design"] }),
  sample({ id: "sample-cedarloop-data", source: "Lever", title: "Data Analyst", company: "Cedarloop",
    location: "Seattle, United States", workplace: "hybrid", salaryMin: 0, salaryMax: 0, posted: "2026-11-23",
    summary: "Fictional sample. Build dashboards and analyse product data.",
    required: ["SQL", "data visualization", "statistics"], niceToHave: ["Python"] }),
  sample({ id: "sample-northgate-qa", source: "Ashby", title: "QA Automation Engineer", company: "Northgate",
    location: "London, UK", workplace: "hybrid", salaryMin: 0, salaryMax: 0, posted: "2026-11-25",
    summary: "Fictional sample. Grow the automated regression suite for a payments app.",
    description: "Relocation support is available. We are not able to offer visa sponsorship for this role.",
    required: ["Playwright", "TypeScript"], niceToHave: ["API testing"] }),
  sample({ id: "sample-tidepool-sdet", source: "Greenhouse", title: "SDET", company: "Tidepool",
    location: "Austin, United States", workplace: "onsite", salaryMin: 0, salaryMax: 0, posted: "2026-11-24",
    summary: "Fictional sample. Build test tooling for a data platform.",
    description: "Visa sponsorship is available for this position.",
    required: ["Python", "API testing"], niceToHave: ["CI/CD"] }),
];
