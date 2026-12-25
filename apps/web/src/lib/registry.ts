/** Every tool the site knows about, as plain data (no React): the build reads it for per-page metadata. */
import { careerKitLive, techVisualLive } from "./products";
import type { ToolEntry } from "@platform/core";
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
import { tools as dataTools } from "@platform/data-lab";
import { tools as aiTools } from "@platform/private-ai";

const careerKit: ToolEntry = {
  id: "job-search",
  name: "Job Search and Application Tracker",
  description: "Match your resume to roles, prepare drafts built only from your own resume lines, and track every application. Live listings are not available yet; you can try matching on fictional samples.",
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
    "The resume, drafts and tracker are kept only for this tab unless you tick \"Remember my resume and tracker on this device\".",
  ],
};

/** Every tool the site knows about. Only "available" ones are listed to users. */
export const registry: ToolEntry[] = [...fileTools, ...imageTools, ...pdfTools, ...govTools, ...studentTools, ...financeTools, ...everydayTools, ...newcomerTools, ...learningTools, ...techvisualTools.filter(t => t.id !== "techvisual" || techVisualLive), ...studioTools, ...mediaTools, ...videoTools, ...devTools, ...dataTools, ...aiTools, ...(careerKitLive ? [careerKit] : [])];

