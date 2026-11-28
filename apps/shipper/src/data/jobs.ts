import type { Source } from "@/lib/store";

export interface RawListing {
  id: string;
  source: Source;
  title: string;
  company: string;
  location: string;
  workplace: "remote" | "hybrid" | "onsite";
  salaryMin: number;
  salaryMax: number;
  posted: string;
  url: string;
  summary: string;
  required: string[];
  niceToHave: string[];
  autofill: boolean;
  /** True when fetched from a real public job board. */
  live?: boolean;
}

// Listings as normalized from public job boards and supported feeds.
// Some roles appear on multiple portals and are merged during dedupe.
export const listings: RawListing[] = [
  ...([
    ["ca", "Software Development Engineer in Test (SDET)", "Toronto, Canada", "remote"],
    ["us", "Senior SDET", "Seattle, United States", "hybrid"],
    ["uk", "QA Automation Engineer", "London, United Kingdom", "hybrid"],
    ["in", "Test Automation Engineer", "Bengaluru, India", "onsite"],
  ] as const).map(([id, title, location, workplace]): RawListing => ({
    id: `sample-qa-${id}`,
    source: "Greenhouse",
    title,
    location,
    workplace,
    company: "Sample QA Team",
    salaryMin: 0,
    salaryMax: 0,
    posted: "2026-11-28",
    url: "https://example.com/",
    summary: "Illustrative QA position covering automated testing for web applications and APIs.",
    required: ["Playwright", "API testing", "TypeScript"],
    niceToHave: ["CI/CD"],
    autofill: false,
  })),

  {
    id: "gh-figma-psd", source: "Greenhouse", title: "Senior Product Designer, Collaboration", company: "Figma",
    location: "New York, NY", workplace: "hybrid", salaryMin: 168000, salaryMax: 210000, posted: "2026-11-25",
    url: "https://boards.greenhouse.io/figma/jobs/5521834",
    summary: "Design multiplayer workflows used by millions of teams, from comments to branching.",
    required: ["Figma", "design systems", "prototyping", "user research", "B2B SaaS"],
    niceToHave: ["accessibility", "front-end"], autofill: true,
  },
  {
    id: "li-figma-psd", source: "LinkedIn", title: "Senior Product Designer - Collaboration", company: "Figma",
    location: "New York, NY", workplace: "hybrid", salaryMin: 168000, salaryMax: 210000, posted: "2026-11-26",
    url: "https://www.linkedin.com/jobs/view/4083321190",
    summary: "Design multiplayer workflows used by millions of teams.",
    required: ["Figma", "design systems", "prototyping", "user research", "B2B SaaS"],
    niceToHave: ["accessibility"], autofill: false,
  },
  {
    id: "ashby-linear-pd", source: "Ashby", title: "Product Designer", company: "Linear",
    location: "Remote (US / EU)", workplace: "remote", salaryMin: 155000, salaryMax: 195000, posted: "2026-11-24",
    url: "https://jobs.ashbyhq.com/linear/7f1c2a04",
    summary: "Shape the issue tracker that fast-moving software teams rely on every day.",
    required: ["Figma", "interaction design", "prototyping", "developer tools"],
    niceToHave: ["front-end", "motion design"], autofill: true,
  },
  {
    id: "lever-plaid-sd", source: "Lever", title: "Staff Product Designer, Payments", company: "Plaid",
    location: "San Francisco, CA", workplace: "hybrid", salaryMin: 190000, salaryMax: 240000, posted: "2026-11-21",
    url: "https://jobs.lever.co/plaid/2b9e7d1c",
    summary: "Lead design for money movement products across consumer and developer surfaces.",
    required: ["fintech", "design systems", "user research", "cross-functional leadership", "data visualization"],
    niceToHave: ["mentoring"], autofill: true,
  },
  {
    id: "wd-capitalone-ux", source: "Workday", title: "Senior Manager, UX Design", company: "Capital One",
    location: "New York, NY", workplace: "onsite", salaryMin: 175000, salaryMax: 205000, posted: "2026-11-20",
    url: "https://capitalone.wd1.myworkdayjobs.com/Capital_One/job/New-York-NY/R198442",
    summary: "Lead a team of designers building digital banking experiences.",
    required: ["people management", "fintech", "accessibility", "design systems"],
    niceToHave: ["user research"], autofill: true,
  },
  {
    id: "indeed-peloton-pd", source: "Indeed", title: "Product Designer II, Member Experience", company: "Peloton",
    location: "New York, NY", workplace: "hybrid", salaryMin: 120000, salaryMax: 150000, posted: "2026-11-22",
    url: "https://www.indeed.com/viewjob?jk=8c41de2f90a3b7e1",
    summary: "Improve onboarding and retention flows for connected fitness members.",
    required: ["Figma", "prototyping", "A/B testing", "mobile design"],
    niceToHave: ["motion design"], autofill: false,
  },
  {
    id: "gd-notion-psd", source: "Glassdoor", title: "Senior Product Designer, AI", company: "Notion",
    location: "Remote (US)", workplace: "remote", salaryMin: 170000, salaryMax: 220000, posted: "2026-11-27",
    url: "https://www.glassdoor.com/job-listing/senior-product-designer-ai-notion-JV_KO0,26_KE27,33.htm?jl=1009512344",
    summary: "Design how AI writes, searches, and organizes knowledge inside Notion.",
    required: ["Figma", "AI products", "prototyping", "B2B SaaS", "interaction design"],
    niceToHave: ["front-end"], autofill: false,
  },
  {
    id: "gh-notion-psd", source: "Greenhouse", title: "Senior Product Designer, AI", company: "Notion",
    location: "Remote (US)", workplace: "remote", salaryMin: 170000, salaryMax: 220000, posted: "2026-11-26",
    url: "https://boards.greenhouse.io/notion/jobs/6340127",
    summary: "Design how AI writes, searches, and organizes knowledge inside Notion.",
    required: ["Figma", "AI products", "prototyping", "B2B SaaS", "interaction design"],
    niceToHave: ["front-end"], autofill: true,
  },
  {
    id: "ashby-ramp-pd", source: "Ashby", title: "Senior Product Designer, Spend Management", company: "Ramp",
    location: "New York, NY", workplace: "onsite", salaryMin: 160000, salaryMax: 215000, posted: "2026-11-19",
    url: "https://jobs.ashbyhq.com/ramp/3d0f88b2",
    summary: "Make corporate cards and expense workflows feel effortless for finance teams.",
    required: ["fintech", "B2B SaaS", "Figma", "data visualization"],
    niceToHave: ["design systems"], autofill: true,
  },
  {
    id: "lever-duolingo-pd", source: "Lever", title: "Product Designer, Learning", company: "Duolingo",
    location: "Pittsburgh, PA", workplace: "hybrid", salaryMin: 135000, salaryMax: 170000, posted: "2026-11-18",
    url: "https://jobs.lever.co/duolingo/a74c11e9",
    summary: "Design lessons and gamified learning loops for 100M+ learners.",
    required: ["mobile design", "A/B testing", "motion design", "user research"],
    niceToHave: ["illustration"], autofill: true,
  },
];
