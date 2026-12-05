/**
 * Honesty guard: the careers tools may only reuse what the résumé already says.
 * These checks run on any draft the user edits or that a tool assembles.
 */
import { mentionsSkill } from "./resume";

const flat = (s: string) => s.toLowerCase().replace(/\s+/g, " ");

/** Lines in a draft whose numbers (years, percentages, counts) do not appear in the résumé. */
export function ungroundedLines(draft: string, resume: { text: string }): string[] {
  const src = flat(resume.text);
  return draft
    .split("\n")
    .map((l) => l.replace(/^•\s*/, "").trim())
    .filter((l) => l.length > 40 && /\d/.test(l))
    .filter((l) => (l.match(/\d+%?/g) ?? []).some((n) => !src.includes(n)));
}

/** Skills (from a posting's lists) that a draft claims but the résumé never mentions. */
export function newSkillClaims(draft: string, resumeText: string, skills: string[]): string[] {
  return [...new Set(skills)].filter((s) => mentionsSkill(draft, s) && !mentionsSkill(resumeText, s));
}

/** Everything the guard found, ready to show next to the draft. Empty means nothing to flag. */
export function honestyReport(draft: string, resumeText: string, skills: string[] = []): string[] {
  return [
    ...newSkillClaims(draft, resumeText, skills).map((s) => `Mentions ${s}, which your résumé doesn't.`),
    ...ungroundedLines(draft, { text: resumeText }).map((l) => `Has a number your résumé doesn't: “${l.length > 90 ? `${l.slice(0, 87)}…` : l}”`),
  ];
}
