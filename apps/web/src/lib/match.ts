import { mentionsSkill, resumeSections, testingRole } from "@/lib/resume-text";
import { useMemo } from "react";
import { listings, type RawListing } from "@/data/jobs";
import { useStore, type Preferences, type Resume, type Source } from "@/lib/store";

export interface Job extends Omit<RawListing, "source" | "url" | "id"> {
  id: string;
  sources: { source: Source; url: string; autofill: boolean }[];
  primaryUrl: string;
  primarySource: Source;
}

export interface Evidence {
  skill: string;
  quote: string;
}

export function groupEvidence(evidence: Evidence[]) {
  const quotes = new Map<string, string[]>();
  for (const { skill, quote } of evidence) {
    const skills = quotes.get(quote) ?? [];
    skills.push(skill);
    quotes.set(quote, skills);
  }
  return [...quotes].map(([quote, skills]) => ({ quote, skills }));
}

export interface Fit {
  score: number;
  evidence: Evidence[];
  missing: string[];
  prefNotes: string[];
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const ATS: Source[] = ["Greenhouse", "Ashby", "Lever", "Workday"];

export function dedupe(raw: RawListing[] = listings): { jobs: Job[]; duplicates: number } {
  const map = new Map<string, Job>();
  for (const l of raw) {
    const key = `${norm(l.company)}|${norm(l.title)}`;
    const existing = map.get(key);
    const src = { source: l.source, url: l.url, autofill: l.autofill };
    if (existing) {
      existing.sources.push(src);
      if (ATS.includes(l.source) && !ATS.includes(existing.primarySource)) {
        existing.primarySource = l.source;
        existing.primaryUrl = l.url;
        existing.autofill = l.autofill;
        existing.id = l.id;
      }
      continue;
    }
    const { source, url, ...rest } = l;
    map.set(key, { ...rest, sources: [src], primaryUrl: url, primarySource: source });
  }
  return { jobs: [...map.values()], duplicates: raw.length - map.size };
}

/** All listings in play: live board results, snapshots of tracked live roles, and (optionally) samples. */
export function useJobs() {
  const live = useStore((s) => s.liveListings);
  const includeSamples = useStore((s) => s.includeSamples);
  const apps = useStore((s) => s.applications);
  return useMemo(() => {
    const seen = new Set(live.map((l) => l.id));
    const tracked = apps.map((a) => a.listing).filter((l): l is RawListing => !!l && !seen.has(l.id));
    const samples = includeSamples || apps.some((a) => !a.listing) ? listings : [];
    const all = [...live, ...tracked, ...samples];
    const result = dedupe(all);
    const visible = includeSamples ? result.jobs : result.jobs.filter((j) => j.live || apps.some((a) => a.jobId === j.id));
    return { jobs: result.jobs, visible, duplicates: result.duplicates, listingCount: all.length, portals: new Set(all.map((l) => l.source)).size };
  }, [live, includeSamples, apps]);
}

function evidenceLines(text: string) {
  const sections = resumeSections(text);
  const priority = ["EXPERIENCE", "PROJECTS", "SUMMARY", "SKILLS"];
  return [...priority.flatMap((title) => sections.filter((section) => section.title === title)),
    ...sections.filter((section) => !priority.includes(section.title))]
    .flatMap(({ title, lines }) => lines.flatMap((line) =>
      line.split(/(?<=[.!?;])\s+(?=[A-Z])|\s+\|\s+/)
        .map((quote) => ({ quote, weight: title === "SKILLS" ? 0.6 : 1 }))));
}

export function scoreJob(job: Job, resume: Resume | null, prefs: Preferences): Fit | null {
  if (!resume) return null;
  const evidence: Evidence[] = [];
  const missing: string[] = [];
  const lines = evidenceLines(resume.text);
  const used = new Set<string>();
  function matchSkill(skill: string) {
    const hits = lines.filter(({ quote }) => mentionsSkill(quote, skill));
    const weight = hits[0]?.weight ?? 0;
    const hit = hits.find((candidate) => candidate.weight === weight && !used.has(candidate.quote)) ?? hits[0];
    if (hit) {
      used.add(hit.quote);
      evidence.push({ skill, quote: hit.quote });
    }
    return weight;
  }
  let requiredEvidence = 0;
  for (const skill of job.required) {
    const weight = matchSkill(skill);
    requiredEvidence += weight;
    if (!weight) missing.push(skill);
  }
  const nice = job.niceToHave.reduce((sum, skill) => sum + matchSkill(skill), 0);
  const prefNotes: string[] = [];
  let pref = 0;
  if (prefs.remote === "any" || prefs.remote === job.workplace) pref += 4;
  else prefNotes.push(`${job.workplace} role, you prefer ${prefs.remote}`);
  if (!job.salaryMax) { pref += 2; prefNotes.push("Salary not listed"); }
  else if (job.salaryMax >= prefs.minSalary) pref += 3;
  else prefNotes.push(`Top of range below your $${Math.round(prefs.minSalary / 1000)}k minimum`);
  const city = norm(prefs.location).split(" ")[0];
  if (!city || job.workplace === "remote" || norm(job.location).includes(city)) pref += 3;
  else prefNotes.push(`Located in ${job.location}`);
  if (!job.required.length && !job.niceToHave.length) {
    prefNotes.push("Posting lists no skills to compare, so this score reflects preferences only");
    return { score: Math.min(50, pref * 5), evidence, missing, prefNotes };
  }
  const req = job.required.length ? requiredEvidence / job.required.length : 1;
  const niceRatio = job.niceToHave.length ? nice / job.niceToHave.length : 0;
  const score = Math.round(req * 78 + niceRatio * 12 + pref);
  return { score: Math.min(100, score), evidence, missing, prefNotes };
}

export const countries = [
  { label: "United States (US)", value: "US", pattern: /\b(?:united states|u\.?s\.?a?|new york|san francisco|pittsburgh|seattle|austin|boston|chicago|california)\b/i },
  { label: "United Kingdom (UK)", value: "UK", pattern: /\b(?:united kingdom|u\.?k|great britain|england|scotland|wales|london|manchester|edinburgh|belfast)\b/i },
  { label: "Canada", value: "Canada", pattern: /\b(?:canada|toronto|vancouver|ottawa|calgary|montr[eé]al|ontario|qu[eé]bec|british columbia)\b/i },
  { label: "India", value: "India", pattern: /\b(?:india|bengaluru|bangalore|hyderabad|mumbai|pune|chennai|delhi|gurugram|noida)\b/i },
];

export function matchesCountry(job: Job, country: string): boolean {
  if (!country) return true;
  const pattern = countries.find((option) => option.value === country)?.pattern;
  return !!pattern?.test(job.location)
    || (job.workplace === "remote" && /\b(?:worldwide|global|anywhere)\b/i.test(job.location));
}

export function matchesQuery(job: Job, q: string): boolean {
  const query = q.replace(/<[^>]*>/g, " ").toLowerCase().trim().replace(/\bstd\b/g, "sdet");
  if (!q.trim()) return true;
  if (!/[a-z0-9]/.test(query)) return false;
  if (/\bremote\b/.test(query) && job.workplace !== "remote") return false;
  if (/\bhybrid\b/.test(query) && job.workplace !== "hybrid") return false;
  const sal = query.match(/\$?(\d{2,3})\s?k/);
  if (sal && job.salaryMax && job.salaryMax < Number(sal[1]) * 1000) return false;
  const stop = new Set(["remote", "hybrid", "jobs", "job", "roles", "role", "in", "at", "for", "with", "a", "an", "the", "and", "or", "over", "above", "paying", "senior", "near", "me"]);
  const terms = (text: string) => text.replace(/\$?\d+\s?k/g, "").split(/[^a-z0-9/+]+/)
    .filter((word) => word.length > 1 && !stop.has(word));
  const hay = `${job.title} ${job.company} ${job.location} ${job.summary} ${job.required.join(" ")} ${job.niceToHave.join(" ")}`.toLowerCase();
  const locationQuery = countries.map((option) => ({
    ...option,
    queryPattern: new RegExp(`\\bin\\s+(?:${option.pattern.source})`, "i"),
  })).find((option) => option.queryPattern.test(query));
  if (locationQuery && !matchesCountry(job, locationQuery.value)) return false;
  const keywords = locationQuery ? query.replace(locationQuery.queryPattern, "") : query;
  return keywords.split(/\bor\b/).filter((group) => group.trim()).some((group) => {
    if (!testingRole.test(group)) return terms(group).every((word) => hay.includes(word));
    return testingRole.test(hay)
      && terms(group.replace(testingRole, "").replace(/\b(?:engineer|engineering)\b/g, ""))
        .every((word) => hay.includes(word));
  }) || !keywords.trim();
}
