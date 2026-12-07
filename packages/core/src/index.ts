/**
 * Tool registry. Every tool the site lists has one entry here, supplied by the module that
 * implements it. The site shows only entries whose status is "available"; planned or
 * experimental tools are never presented as working.
 */

export type ToolCategory =
  | "learn"
  | "create"
  | "careers"
  | "move-abroad"
  | "government"
  | "files"
  | "ai"
  | "students"
  | "finance"
  | "everyday";

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  learn: "Learn",
  create: "Create",
  careers: "Careers",
  "move-abroad": "Move Abroad",
  government: "Government Applications",
  files: "Files and Documents",
  ai: "AI Tools",
  students: "Student Tools",
  finance: "Finance",
  everyday: "Everyday Utilities",
};

/** Where user data goes while the tool runs. */
export type PrivacyClass =
  /** Everything happens in this browser tab; nothing is sent anywhere. */
  | "local-only"
  /** Runs locally, but the tool fetches public data (never user data) from the site. */
  | "local-with-public-data";

export type ToolStatus = "available" | "experimental" | "planned" | "unavailable";

export interface ToolEntry {
  id: string;
  name: string;
  description: string;
  category: ToolCategory;
  /** Route path in the web app, e.g. "/regex-tester". */
  route: string;
  /** Search terms beyond the name and description. */
  keywords: string[];
  /** File formats the tool reads or writes, e.g. ["md", "html"]. Empty if none. */
  formats: { input: string[]; output: string[] };
  /** Plain-language processing requirement, e.g. "Runs in the main thread, instant". */
  processing: string;
  /** Browser APIs required beyond a modern evergreen browser. */
  browserRequirements: string[];
  privacy: PrivacyClass;
  /** True when the tool works without a network connection after the page has loaded. */
  offline: boolean;
  status: ToolStatus;
  /** Third-party packages the tool depends on at runtime. */
  dependencies: string[];
  knownLimitations: string[];
  /**
   * Set on dedicated pages that are a preset of another tool (e.g. "HEIC to JPG" of the Image
   * Converter). The home page lists them under that tool instead of as separate cards.
   */
  variantOf?: string;
}

export function availableTools(tools: readonly ToolEntry[]): ToolEntry[] {
  return tools.filter((t) => t.status === "available");
}

const fold = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

/**
 * Ranks tools for a free-text query: name matches first, then keywords, then description.
 * Every word of the query must appear somewhere in the tool's text.
 */
export function searchTools(tools: readonly ToolEntry[], query: string): ToolEntry[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...tools];
  const scored: { tool: ToolEntry; score: number }[] = [];
  for (const tool of tools) {
    const name = fold(tool.name);
    const keywords = fold(tool.keywords.join(" "));
    const rest = fold(`${tool.description} ${CATEGORY_LABELS[tool.category]} ${tool.formats.input.join(" ")} ${tool.formats.output.join(" ")}`);
    let score = 0;
    let all = true;
    for (const w of words) {
      if (name.includes(w)) score += 10;
      else if (keywords.includes(w)) score += 5;
      else if (rest.includes(w)) score += 1;
      else all = false;
    }
    if (all) scored.push({ tool, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name)).map((s) => s.tool);
}

/** Checks registry invariants. Returns a list of problems (empty when valid). */
export function validateRegistry(tools: readonly ToolEntry[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const routes = new Set<string>();
  for (const t of tools) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id)) problems.push(`${t.id}: id must be kebab-case`);
    if (ids.has(t.id)) problems.push(`${t.id}: duplicate id`);
    ids.add(t.id);
    if (!/^\/[a-z0-9/-]+$/.test(t.route)) problems.push(`${t.id}: route must be a lowercase path`);
    if (routes.has(t.route)) problems.push(`${t.id}: duplicate route ${t.route}`);
    routes.add(t.route);
    if (!t.name.trim() || !t.description.trim()) problems.push(`${t.id}: name and description are required`);
    if (!(t.category in CATEGORY_LABELS)) problems.push(`${t.id}: unknown category ${t.category}`);
    if (t.variantOf && !tools.some((p) => p.id === t.variantOf && !p.variantOf)) problems.push(`${t.id}: variantOf must name a top-level tool`);
  }
  return problems;
}

export * from "./handoff";
export * from "./usage";
