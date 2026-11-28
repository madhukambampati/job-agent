"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";

type Workplace = "remote" | "hybrid" | "onsite";
interface Listing {
  id: string;
  source: "Greenhouse" | "Lever" | "Ashby" | "Workday";
  title: string;
  company: string;
  location: string;
  workplace: Workplace;
  salaryMin: number;
  salaryMax: number;
  posted: string;
  url: string;
  summary: string;
  required: string[];
  niceToHave: string[];
  autofill: boolean;
  live: true;
}

const SKILLS = [
  "figma", "sketch", "design systems", "prototyping", "user research", "usability testing", "interaction design", "visual design", "motion design", "accessibility", "wcag", "information architecture", "b2b saas", "fintech", "payments", "developer tools", "mobile", "ios", "android",
  "javascript", "typescript", "react", "next.js", "vue", "angular", "node.js", "python", "go", "golang", "rust", "java", "kotlin", "swift", "ruby", "rails", "php", "c++", "c#", ".net", "scala", "elixir",
  "graphql", "rest", "grpc", "sql", "postgres", "postgresql", "mysql", "mongodb", "redis", "kafka", "spark", "airflow", "dbt", "snowflake", "bigquery", "databricks",
  "aws", "gcp", "azure", "kubernetes", "docker", "terraform", "ci/cd", "linux", "distributed systems", "microservices", "security", "observability",
  "machine learning", "deep learning", "llm", "nlp", "computer vision", "pytorch", "tensorflow", "statistics", "a/b testing", "experimentation", "data visualization", "tableau", "looker", "excel",
  "product management", "roadmap", "stakeholder management", "agile", "scrum", "jira", "okrs", "go-to-market", "analytics", "seo", "content strategy", "copywriting", "growth", "crm", "salesforce", "hubspot", "customer success", "enterprise sales", "negotiation",
  "front-end", "frontend", "back-end", "backend", "full-stack", "html", "css", "tailwind", "testing", "leadership", "mentoring", "management", "hiring",
];

const decode = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const strip = (html: string) => decode(decode(html)).replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();

function has(text: string, term: string) {
  const esc = term.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`, "i").test(text);
}

function skills(title: string, desc: string) {
  const parts = desc.split(/nice to have|bonus points|preferred qualifications|it'?s a plus|bonus if/i);
  const main = `${title}\n${parts[0] ?? ""}`;
  const extra = parts.slice(1).join("\n");
  const required = SKILLS.filter((s) => has(main, s)).slice(0, 8);
  const niceToHave = SKILLS.filter((s) => !required.includes(s) && has(extra, s)).slice(0, 5);
  return { required, niceToHave };
}

function salary(text: string): [number, number] {
  const m = text.match(/\$\s?(\d{2,3})(?:,(\d{3})|\s?[kK])\s*(?:-|–|—|to)\s*\$?\s?(\d{2,3})(?:,(\d{3})|\s?[kK])/);
  if (!m) return [0, 0];
  const a = Number(m[1]) * 1000 + (m[2] ? Number(m[2]) % 1000 : 0);
  const b = Number(m[3]) * 1000 + (m[4] ? Number(m[4]) % 1000 : 0);
  return a >= 20000 && b >= a ? [a, b] : [0, 0];
}

function workplace(loc: string, hint?: string): Workplace {
  const s = `${hint ?? ""} ${loc}`.toLowerCase();
  if (s.includes("remote")) return "remote";
  if (s.includes("hybrid")) return "hybrid";
  return "onsite";
}

const titleCase = (s: string) => s.replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const day = (d: string | number | undefined) => {
  const t = d ? new Date(d) : new Date();
  return isNaN(t.getTime()) ? new Date().toISOString().slice(0, 10) : t.toISOString().slice(0, 10);
};

async function getJson(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers: { Accept: "application/json", "User-Agent": "JobAgent/1.0", ...(init?.headers ?? {}) } });
  if (res.status === 404) throw new Error("Board not found. Check the company's board name.");
  if (!res.ok) throw new Error(`Portal responded with ${res.status}.`);
  return res.json();
}

async function greenhouse(slug: string): Promise<Listing[]> {
  const data = await getJson(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`);
  const company = titleCase(slug);
  return (data.jobs ?? []).map((j: any) => {
    const desc = strip(String(j.content ?? ""));
    const loc = String(j.location?.name ?? "");
    const [salaryMin, salaryMax] = salary(desc);
    return {
      id: `live-gh-${slug}-${j.id}`, source: "Greenhouse", title: String(j.title), company: String(j.company_name ?? company), location: loc || "Not listed",
      workplace: workplace(loc), salaryMin, salaryMax, posted: day(j.updated_at), url: String(j.absolute_url), summary: desc.slice(0, 600),
      ...skills(String(j.title), desc), autofill: true, live: true,
    } as Listing;
  });
}

async function lever(slug: string): Promise<Listing[]> {
  const data = await getJson(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
  if (!Array.isArray(data)) throw new Error("Unexpected response from Lever.");
  return data.map((j: any) => {
    const lists = (j.lists ?? []).map((l: any) => `${l.text}\n${strip(String(l.content ?? ""))}`).join("\n");
    const desc = `${j.descriptionPlain ?? strip(String(j.description ?? ""))}\n${lists}`;
    const loc = String(j.categories?.location ?? (j.categories?.allLocations ?? []).join(", ") ?? "");
    let [salaryMin, salaryMax] = salary(desc);
    if (j.salaryRange?.min && j.salaryRange?.max && (j.salaryRange.interval ?? "per-year-salary").includes("year")) [salaryMin, salaryMax] = [j.salaryRange.min, j.salaryRange.max];
    return {
      id: `live-lever-${slug}-${j.id}`, source: "Lever", title: String(j.text), company: titleCase(slug), location: loc || "Not listed",
      workplace: workplace(loc, j.workplaceType), salaryMin, salaryMax, posted: day(j.createdAt), url: String(j.hostedUrl), summary: desc.slice(0, 600),
      ...skills(String(j.text), desc), autofill: true, live: true,
    } as Listing;
  });
}

async function ashby(slug: string): Promise<Listing[]> {
  const data = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`);
  return (data.jobs ?? []).filter((j: any) => j.isListed !== false).map((j: any) => {
    const desc = String(j.descriptionPlain ?? strip(String(j.descriptionHtml ?? "")));
    const loc = String(j.location ?? "");
    const comp = String(j.compensation?.compensationTierSummary ?? j.compensation?.scrapeableCompensationSalarySummary ?? "");
    let [salaryMin, salaryMax] = salary(comp);
    if (!salaryMax) [salaryMin, salaryMax] = salary(desc);
    return {
      id: `live-ashby-${slug}-${j.id}`, source: "Ashby", title: String(j.title), company: titleCase(slug), location: loc || "Not listed",
      workplace: j.isRemote ? "remote" : workplace(loc, j.workplaceType), salaryMin, salaryMax, posted: day(j.publishedAt), url: String(j.jobUrl ?? j.applyUrl), summary: desc.slice(0, 600),
      ...skills(String(j.title), desc), autofill: true, live: true,
    } as Listing;
  });
}

/** Workday boards are given as "company.wd5.myworkdayjobs.com/SiteName". */
async function workday(board: string, search: string): Promise<Listing[]> {
  const m = board.replace(/^https?:\/\//, "").match(/^([a-z0-9-]+)\.(wd\d+)\.myworkdayjobs\.com\/(?:[a-z]{2}-[A-Z]{2}\/)?([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('Use the format "company.wd5.myworkdayjobs.com/SiteName".');
  const [, tenant, wd, site] = m;
  const host = `https://${tenant}.${wd}.myworkdayjobs.com`;
  const data = await getJson(`${host}/wday/cxs/${tenant}/${site}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ appliedFacets: {}, limit: 20, offset: 0, searchText: search }),
  });
  return (data.jobPostings ?? []).map((j: any) => {
    const loc = String(j.locationsText ?? "");
    return {
      id: `live-wd-${tenant}-${String(j.externalPath).split("/").pop()}`, source: "Workday", title: String(j.title), company: titleCase(tenant), location: loc || "Not listed",
      workplace: workplace(loc, j.remoteType), salaryMin: 0, salaryMax: 0, posted: day(undefined), url: `${host}/${site}${j.externalPath}`,
      summary: `${j.title} at ${titleCase(tenant)}${loc ? ` · ${loc}` : ""}. ${j.postedOn ?? ""}`.trim(),
      ...skills(String(j.title), ""), autofill: true, live: true,
    } as Listing;
  });
}

export const fetchBoards = action({
  args: {
    boards: v.array(v.object({ source: v.union(v.literal("Greenhouse"), v.literal("Lever"), v.literal("Ashby"), v.literal("Workday")), slug: v.string() })),
    keywords: v.array(v.string()),
  },
  handler: async (_ctx, { boards, keywords }) => {
    const kw = keywords.map((k) => k.toLowerCase().trim()).filter((k) => k.length > 1);
    const results = await Promise.allSettled(
      boards.slice(0, 12).map(async (b) => {
        const slug = b.slug.trim();
        const list =
          b.source === "Greenhouse" ? await greenhouse(slug) : b.source === "Lever" ? await lever(slug) : b.source === "Ashby" ? await ashby(slug) : await workday(slug, kw.join(" "));
        const matched = kw.length ? list.filter((l) => kw.some((k) => l.title.toLowerCase().includes(k))) : list;
        return { board: `${b.source}: ${slug}`, total: list.length, listings: matched.slice(0, 40) };
      }),
    );
    const listings: Listing[] = [];
    const report: { board: string; ok: boolean; total: number; matched: number; message: string }[] = [];
    results.forEach((r, i) => {
      const board = `${boards[i].source}: ${boards[i].slug}`;
      if (r.status === "fulfilled") {
        listings.push(...r.value.listings);
        report.push({ board, ok: true, total: r.value.total, matched: r.value.listings.length, message: "" });
      } else {
        report.push({ board, ok: false, total: 0, matched: 0, message: r.reason instanceof Error ? r.reason.message : "Could not reach this board." });
      }
    });
    return { listings, report, fetchedAt: Date.now() };
  },
});
