/** Résumé text parsing: sections, role, and skill mentions. Pure functions, no I/O. */
const headings: Record<string, string> = {
  "professional summary": "SUMMARY", "career summary": "SUMMARY", summary: "SUMMARY", profile: "SUMMARY", "about me": "SUMMARY",
  "technical skills": "SKILLS", "core skills": "SKILLS", "core competencies": "SKILLS", skills: "SKILLS", technologies: "SKILLS",
  "work experience": "EXPERIENCE", "professional experience": "EXPERIENCE", "employment history": "EXPERIENCE", experience: "EXPERIENCE",
  projects: "PROJECTS", "selected projects": "PROJECTS", "personal projects": "PROJECTS",
  "education and training": "EDUCATION", education: "EDUCATION", certifications: "CERTIFICATIONS", "certifications and training": "CERTIFICATIONS",
};

export function resumeLines(text: string): string[] {
  return text.split(/\r?\n|[•●▪]/)
    .map((line) => line.trim().replace(/^[-–*]\s+/, "").replace(/\s+/g, " "))
    .filter((line) => line && !/^\[Page \d+\]$/i.test(line));
}

export function resumeSections(text: string) {
  const sections: { title: string; lines: string[] }[] = [{ title: "", lines: [] }];
  let section = sections[0];
  for (const line of resumeLines(text)) {
    const [label, ...rest] = line.split(":");
    const title = headings[label.trim().toLowerCase()];
    if (typeof title === "string") {
      section = { title, lines: [] };
      sections.push(section);
      if (rest.length && rest.join(":").trim()) section.lines.push(rest.join(":").trim());
    } else {
      section.lines.push(line);
    }
  }
  return sections;
}

export const testingRole = /\b(?:sdet|software development engineer in test|software engineer in test|qa automation|quality assurance automation|test automation)\b/i;

export function inferRole(text: string): string {
  const sections = resumeSections(text);
  const header = sections[0].lines.slice(0, 5);
  const experience = sections.find((section) => section.title === "EXPERIENCE")?.lines.slice(0, 3) ?? [];
  const summary = sections.find((section) => section.title === "SUMMARY")?.lines.slice(0, 1) ?? [];
  const roles = /\b(?:(?:senior|junior|staff|lead|principal)\s+)?(?:software development engineer in test|software engineer in test|sdet|qa automation engineer|test automation engineer|quality assurance engineer|qa engineer|product designer|software engineer|data analyst)\b/i;
  const match = [...header, ...experience, ...summary].map((line) => line.match(roles)?.[0]).find(Boolean);
  return match?.toLowerCase().replace(/\b(?:sdet|qa)\b|\b[a-z]/g, (word) => word.toUpperCase()) ?? "";
}

const skillAliases: Record<string, RegExp> = {
  "api testing": /\b(?:api(?:s)?[ -]?(?:testing|automation|tests?)|(?:tested|testing|automated)\s+(?:rest\s+)?apis?|rest[ -]?assured|postman|supertest)\b/i,
  "ci/cd": /\b(?:ci\s*\/\s*cd|continuous integration|continuous delivery|github actions|jenkins|gitlab ci|azure pipelines)\b/i,
};

export function mentionsSkill(line: string, skill: string): boolean {
  const key = skill.trim().toLowerCase();
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !!key && (new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, "i").test(line) || !!skillAliases[key]?.test?.(line));
}
