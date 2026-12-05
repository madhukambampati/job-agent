/**
 * Scaffold for the scheduled public-listings pipeline (D-007). It stays switched off until each
 * source's terms have been reviewed (risk R1); until then no listing is fetched by anything.
 * The validator below is what the pipeline's output must pass before the site shows it.
 */
import type { RawListing, Source } from "./types";

export const PIPELINE = {
  enabled: false,
  reason: "Off until the terms of each job source have been reviewed (risk R1).",
  /** Sources cleared for use. Empty until the review is done. */
  sources: [] as Source[],
} as const;

const SOURCES: Source[] = ["Greenhouse", "Ashby", "Lever", "Workday", "LinkedIn", "Indeed", "Glassdoor"];
const str = (v: unknown, max = 400): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const list = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 40 && v.every((x) => str(x, 80));

/** Accepts one pipeline record only if every field is present and sane; otherwise null. */
export function validateListing(v: unknown): RawListing | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!str(o.id, 120) || !SOURCES.includes(o.source as Source) || !str(o.title, 200) || !str(o.company, 200) || !str(o.location, 200)) return null;
  if (!["remote", "hybrid", "onsite"].includes(o.workplace as string)) return null;
  if (!str(o.url, 2000) || !/^https:\/\//.test(o.url)) return null;
  if (!str(o.posted, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(o.posted)) return null;
  const n = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x < 10_000_000;
  if (!n(o.salaryMin) || !n(o.salaryMax) || !list(o.required) || !list(o.niceToHave)) return null;
  if (typeof o.summary !== "string" || o.summary.length > 2000) return null;
  if (o.description !== undefined && (typeof o.description !== "string" || o.description.length > 50_000)) return null;
  return {
    id: o.id, source: o.source as Source, title: o.title, company: o.company, location: o.location,
    workplace: o.workplace as RawListing["workplace"], salaryMin: o.salaryMin as number, salaryMax: o.salaryMax as number,
    posted: o.posted, url: o.url, summary: o.summary, description: o.description as string | undefined,
    required: o.required, niceToHave: o.niceToHave, autofill: false, live: true,
  };
}
