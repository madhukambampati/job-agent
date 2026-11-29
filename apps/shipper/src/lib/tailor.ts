import { mentionsSkill, resumeSections } from "@/lib/resume-text";
import { groupEvidence, type Evidence, type Job } from "@/lib/match";
import type { Preferences, Resume } from "@/lib/store";

export interface Contact {
  name: string;
  headline: string;
  email: string;
  phone: string;
  linkedin: string;
  location: string;
}

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export function parseContact(resume: Resume): Contact {
  const [header] = resumeSections(resume.text);
  const first = header.lines[0] ?? "";
  const location = header.lines.slice(0, 5).flatMap((line) => line.split(/\s[–—]\s|\|/))
    .map((part) => part.trim())
    .find((part) => /^[\p{L} .'-]+,\s*(?:[A-Z]{2}|Canada|India|United States|United Kingdom)$/u.test(part)) ?? "";
  const [name, ...rest] = first.split(/\s[—–-]\s|,\s|\|/);
  return {
    name: clean(name ?? "").slice(0, 60),
    headline: clean(rest.join(", ")),
    location,
    email: resume.text.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "",
    phone: resume.text.match(/\+?\d[\d\s().-]{8,}\d/)?.[0] ?? "",
    linkedin: resume.text.match(/linkedin\.com\/in\/[\w-]+/i)?.[0] ?? "",
  };
}

function relevance(line: string, job: Job) {
  return job.required.filter((skill) => mentionsSkill(line, skill)).length * 2
    + job.niceToHave.filter((skill) => mentionsSkill(line, skill)).length;
}

const dates = /\b(?:19|20)\d{2}\s*(?:[–—-]|to)\s*(?:(?:19|20)\d{2}|present|current|now)\b/i;

function selectHighlights(lines: string[], job: Job, limit: number): string[] {
  const ranked = lines.map((line, index) => ({ line, index, score: relevance(line, job) }));
  const matches = ranked.filter(({ score }) => score > 0);
  return (matches.length ? matches : ranked)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index)
    .map(({ line }) => line);
}

/** Keeps original section and role context while picking the most relevant source lines. */
export function tailorResume(resume: Resume, job: Job): string {
  const [header, ...sections] = resumeSections(resume.text);
  const out = [header.lines.slice(0, 5).join("\n")];
  const unsectioned = header.lines.slice(5);
  if (unsectioned.length) sections.unshift({ title: "", lines: unsectioned });
  for (const { title, lines } of sections) {
    let selected: string[];
    if (title === "EXPERIENCE" || title === "PROJECTS") {
      const entries: { heading?: string; lines: string[] }[] = [{ lines: [] }];
      for (const line of lines) {
        if (dates.test(line)) entries.push({ heading: line, lines: [] });
        else entries[entries.length - 1].lines.push(line);
      }
      selected = entries.flatMap(({ heading, lines: details }) => {
        const highlights = selectHighlights(details, job, heading ? 2 : 4);
        return heading ? [heading, ...highlights.map((line) => `• ${line}`), ""] : highlights;
      });
    } else if (title === "EDUCATION" || title === "CERTIFICATIONS") {
      selected = lines;
    } else if (title === "SKILLS") {
      selected = [...lines].sort((a, b) => relevance(b, job) - relevance(a, job)).slice(0, 7);
    } else {
      selected = selectHighlights(lines, job, title === "SUMMARY" ? 1 : 3);
      if (title === "SUMMARY" && selected[0]) {
        selected = [selected[0].split(/(?<=[.!?])\s+(?=[A-Z])/).slice(0, 2).join(" ")];
      }
    }
    const content = selected.join("\n").trim();
    if (content) out.push(title ? `${title}\n${content}` : content);
  }
  return out.filter(Boolean).join("\n\n");
}

/** Short cover note assembled from verbatim résumé evidence. */
export function coverNote(resume: Resume, job: Job, prefs: Preferences, evidence: Evidence[]): string {
  const c = parseContact(resume);
  const picks = groupEvidence(evidence).slice(0, 3);
  const para = picks.length
    ? `A few things from my background that line up with the role:\n${picks.map(({ quote, skills }) => `• ${skills.join(", ")}: ${quote.replace(/\.$/, "")}.`).join("\n")}`
    : `My résumé is attached for your review.`;
  return [
    `Hi ${(/\bteam$/i.test(job.company) ? job.company : `${job.company} team`)},`,
    "",
    `I'm applying for the ${job.title} role${job.workplace === "remote" ? "" : ` in ${job.location}`}.`,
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
