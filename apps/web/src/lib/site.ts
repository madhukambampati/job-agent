import { useEffect } from "react";
import { brandFromEnv } from "@platform/config";
import { validateRegistry, type ToolEntry } from "@platform/core";
import { tools as everydayTools } from "@platform/everyday-tools";
import { tools as fileTools } from "@platform/file-center";
import { tools as imageTools } from "@platform/image-tools";
import { tools as pdfTools } from "@platform/pdf-tools";
import { tools as govTools } from "@platform/gov-center";
import { tools as financeTools } from "@platform/finance-tools";
import { tools as studentTools } from "@platform/student-tools";
import { tools as newcomerTools } from "@platform/newcomer-hub";
import { tools as learningTools } from "@platform/learning-academy";
import { tools as techvisualTools } from "@platform/techvisual";
import { tools as studioTools } from "@platform/studios";
import { tools as mediaTools } from "@platform/media";
import { tools as videoTools } from "@platform/video";
import { tools as devTools } from "@platform/dev-tools";
import { tools as aiTools } from "@platform/private-ai";

export const brand = brandFromEnv(import.meta.env as Record<string, string | undefined>);

const careerKit: ToolEntry = {
  id: "job-search",
  name: "Job Search and Application Tracker",
  description: "Match your résumé to roles, prepare drafts built only from your own résumé lines, and track every application. Live listings are not available yet; you can try matching on fictional samples.",
  category: "careers",
  route: "/careers",
  keywords: ["jobs", "resume", "résumé", "cv", "career", "tracker", "applications", "ats", "cover letter"],
  formats: { input: ["pdf", "docx", "txt"], output: ["txt", "pdf (via print)"] },
  processing: "On this device; PDF text extraction runs in a background worker",
  browserRequirements: [],
  privacy: "local-only",
  offline: true,
  status: "available",
  dependencies: ["pdfjs-dist", "mammoth"],
  knownLimitations: [
    "Live job listings are not available yet: only fictional samples, off by default.",
    "Match scores are keyword-based estimates, not an employer's ATS score.",
    "The résumé, drafts and tracker are kept only for this tab unless you tick \"Remember my résumé and tracker on this device\".",
  ],
};

/** Every tool the site knows about. Only "available" ones are listed to users. */
export const registry: ToolEntry[] = [...fileTools, ...imageTools, ...pdfTools, ...govTools, ...studentTools, ...financeTools, ...everydayTools, ...newcomerTools, ...learningTools, ...techvisualTools, ...studioTools, ...mediaTools, ...videoTools, ...devTools, ...aiTools, careerKit];

if (import.meta.env.DEV) {
  const problems = validateRegistry(registry);
  if (problems.length) console.error("Tool registry problems:", problems);
}

export function toolById(id: string): ToolEntry {
  const t = registry.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown tool ${id}`);
  return t;
}

export function usePageTitle(title?: string, tagline: string = brand.tagline) {
  useEffect(() => {
    document.title = title ? `${title} · ${brand.name}` : `${brand.name}: ${tagline}`;
  }, [title, tagline]);
}
