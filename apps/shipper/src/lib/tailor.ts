import type { Job } from "@/lib/match";
import type { Preferences, Resume } from "@/lib/store";

export interface Contact {
  name: string;
  headline: string;
  email: string;
  phone: string;
  linkedin: string;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function lines(text: string): string[] {
  return text
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z])|\s*•\s*/)
    .map(clean)
    .filter((l) => l.length > 2);
}

export function parseContact(resume: Resume): Contact {
  const first = clean(resume.text.split(/\n/).find((l) => l.trim()) ?? "");
  const [name, ...rest] = first.split(/\s[—–-]\s|,\s|\|/);
  return {
    name: clean(name ?? "").slice(0, 60),
    headline: clean(rest.join(", ")),
    email: resume.text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "",
    phone: resume.text.match(/\+?\d[\d\s().-]{8,}\d/)?.[0] ?? "",
    linkedin: resume.text.match(/linkedin\.com\/in\/[\w-]+/i)?.[0] ?? "",
  };
}

function terms(job: Job) {
  return [...job.required, ...job.niceToHave].map((t) => t.toLowerCase());
}

function relevance(line: string, job: Job) {
  const l = line.toLowerCase();
  return terms(job).reduce((n, t) => n + (l.includes(t) ? (job.required.map((r) => r.toLowerCase()).includes(t) ? 2 : 1) : 0), 0);
}

/** Reorders and selects the user's own résumé lines. Never adds a claim that isn't in the source text. */
export function tailorResume(resume: Resume, job: Job): string {
  const all = lines(resume.text);
  const header = all[0] ?? "";
  const body = all.slice(1);
  const summary = body.find((l) => /^summary:/i.test(l));
  const skillsLine = body.find((l) => /^skills:/i.test(l));
  const rest = body.filter((l) => l !== summary && l !== skillsLine && !/^experience$/i.test(l));
  const ranked = rest.map((l, i) => ({ l, i, r: relevance(l, job) }));
  const relevant = ranked.filter((x) => x.r > 0).sort((a, b) => b.r - a.r || a.i - b.i).map((x) => x.l);
  const other = ranked.filter((x) => x.r === 0).map((x) => x.l);

  let skills = "";
  if (skillsLine) {
    const items = skillsLine.replace(/^skills:\s*/i, "").replace(/\.$/, "").split(/,\s*/).map(clean).filter(Boolean);
    const t = terms(job);
    const hit = items.filter((s) => t.some((x) => s.toLowerCase().includes(x)));
    skills = [...hit, ...items.filter((s) => !hit.includes(s))].join(", ");
  }

  const out = [header, ""];
  if (summary) out.push("SUMMARY", summary.replace(/^summary:\s*/i, ""), "");
  if (relevant.length) out.push(`EXPERIENCE MOST RELEVANT TO ${job.title.toUpperCase()}`, ...relevant.map((l) => `• ${l}`), "");
  if (other.length) out.push("ADDITIONAL EXPERIENCE", ...other.map((l) => `• ${l}`), "");
  if (skills) out.push("SKILLS", skills);
  return out.join("\n").trim();
}

/** Short cover note assembled from verbatim résumé evidence. */
export function coverNote(resume: Resume, job: Job, prefs: Preferences, evidence: { skill: string; quote: string }[]): string {
  const c = parseContact(resume);
  const picks = evidence.slice(0, 3);
  const para = picks.length
    ? `A few things from my background that line up with the role:\n${picks.map((e) => `• ${e.skill}: ${e.quote.replace(/\.$/, "")}.`).join("\n")}`
    : `My résumé is attached for your review.`;
  return [
    `Hi ${job.company} team,`,
    "",
    `I'm applying for the ${job.title} role${job.workplace === "remote" ? "" : ` in ${job.location}`}. ${job.summary}`,
    "",
    para,
    "",
    `I'd welcome a conversation about how I could contribute.${prefs.location ? ` I'm based in ${prefs.location}.` : ""}`,
    "",
    "Best,",
    c.name || "",
    [c.email, c.phone].filter(Boolean).join(" · "),
  ]
    .join("\n")
    .trim();
}

/** Flags lines in an edited draft that contain no wording from the original résumé. */
export function ungroundedLines(draft: string, resume: Resume): string[] {
  const src = resume.text.toLowerCase().replace(/\s+/g, " ");
  return draft
    .split("\n")
    .map((l) => l.replace(/^•\s*/, "").trim())
    .filter((l) => l.length > 40 && /\d/.test(l))
    .filter((l) => {
      const nums = l.match(/\d+%?/g) ?? [];
      return nums.some((n) => !src.includes(n));
    });
}

export function download(name: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
