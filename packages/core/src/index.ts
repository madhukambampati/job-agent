/**
 * Tool registry. Every tool the site lists has one entry here, supplied by the module that
 * implements it. The site shows only entries whose status is "available"; planned or
 * experimental tools are never presented as working.
 */

import { translateSearch } from "./search-aliases";
export { billWithTip, fraction as decimalFraction } from "./money";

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

/** Words that carry no meaning in a task phrase ("make a resume", "how to split bills"). */
const STOP_WORDS = new Set([
  "a", "an", "the", "my", "your", "our", "to", "for", "of", "in", "on", "into", "from", "with", "and", "or",
  "how", "do", "i", "can", "me", "please", "make", "create", "get", "want", "need", "tool", "tools", "online", "free",
]);

/**
 * Forms of a query word to look for: the word itself, its singular (bills → bill, copies → copy,
 * boxes → box) and its stem without a verb or noun ending (calculate → calculat, resizing → resiz,
 * converter → convert), so "Calculate salary" finds the Salary Calculator.
 */
export function wordForms(w: string): string[] {
  const forms = new Set([w]);
  if (w.length > 3) {
    if (w.endsWith("ies")) forms.add(`${w.slice(0, -3)}y`);
    else if (/(ses|xes|zes|ches|shes)$/.test(w)) forms.add(w.slice(0, -2));
    else if (w.endsWith("s") && !w.endsWith("ss")) forms.add(w.slice(0, -1));
  }
  for (const base of [...forms]) {
    const stem = base.replace(/(ing|ion|ions|er|ers|or|ors|ed|e)$/, "");
    if (stem.length >= 4 && stem !== base) forms.add(stem);
  }
  return [...forms];
}

function orderedIn(text: string, words: string[][]): boolean {
  let at = 0;
  for (const forms of words) {
    const found = forms.map((f) => text.indexOf(f, at)).filter((i) => i >= 0);
    if (!found.length) return false;
    at = Math.min(...found) + 1;
  }
  return true;
}

/**
 * Ranks tools for a free-text query: name matches first, then keywords, then description.
 * Filler words are ignored and plurals and word endings are forgiven. Tools that match every
 * remaining word come first; when none does, tools matching the most words are returned instead,
 * so a task phrase such as "Resize passport photo" still finds tools.
 */
/** A single insertion, deletion, substitution or adjacent swap in a meaningful Latin word. */
function oneTypo(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1 || !/^[a-z]{4,}$/.test(a)) return false;
  if (a.length === b.length) {
    const diff = [...a].map((c, i) => c === b[i] ? -1 : i).filter((i) => i >= 0);
    return diff.length === 1 || (diff.length === 2 && diff[1] === diff[0]! + 1 && a[diff[0]!] === b[diff[1]!] && a[diff[1]!] === b[diff[0]!]);
  }
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  let at = 0;
  while (at < short.length && short[at] === long[at]) at++;
  return short.slice(at) === long.slice(at + 1);
}

// A one-edit match to a complete title can be stronger than a loose substring
// ("marge pdf" otherwise matches the stem in "margins"). Never guess acronyms.
function nearTitle(name: string, terms: string[]): boolean {
  if (terms.length < 2 || terms.length > 6) return false;
  const title = name.split(/\s+/).filter(word => !STOP_WORDS.has(word));
  if (title.length !== terms.length) return false;
  let changed = false;
  for (let i = 0; i < terms.length; i++) {
    if (terms[i] === title[i]) continue;
    if (changed || title[i]!.length < 4 || !oneTypo(terms[i]!, title[i]!)) return false;
    changed = true;
  }
  return changed;
}

// Break ties for broad category searches using fixed quick actions. No usage tracking.
const quickActions = new Map([
  ["pdf", ["merge-pdf", "compress-pdf", "split-pdf", "sign-pdf"]],
  ["image", ["image-compressor", "image-converter", "image-resizer", "image-cropper"]],
]);

const vocabularyCache = new WeakMap<readonly ToolEntry[], { words: string[]; forms: Set<string> }>();
/** A conservative local spelling hint; returns null for valid words, aliases and weak matches. */
export function suggestSearch(tools: readonly ToolEntry[], query: string): string | null {
  const terms = translateSearch(query).split(/[\s,.;:!?/]+/).filter(Boolean);
  let vocabulary = vocabularyCache.get(tools);
  if (!vocabulary) {
    const words = [...new Set(tools.flatMap(t => [t.name, ...t.keywords].join(" ").toLowerCase().split(/[^a-z]+/).filter(Boolean)))];
    vocabulary = { words, forms: new Set(words.flatMap(wordForms)) };
    vocabularyCache.set(tools, vocabulary);
  }
  const content = terms.filter(w => !STOP_WORDS.has(w));
  if (content.length > 1 && content.some(word => !vocabulary.forms.has(word))) {
    const nearby = tools.filter(t => nearTitle(fold(t.name), content));
    if (nearby.length === 1) return fold(nearby[0]!.name);
  }
  let changed = false;
  const corrected = terms.map(term => {
    if (STOP_WORDS.has(term) || wordForms(term).some(f => vocabulary.forms.has(f))) return term;
    const candidates = vocabulary.words.filter(word => oneTypo(term, word));
    if (candidates.length !== 1) return term;
    changed = true;
    return candidates[0]!;
  }).join(" ");
  return changed && searchTools(tools, corrected).length ? corrected : null;
}

// Cache only catalogue tokens, never a query. The dictionary can be collected
// with its source list when the locale or downloaded keywords change.
const typoForms = new WeakMap<readonly ToolEntry[], Map<string, string[]>>();

export function searchTools(tools: readonly ToolEntry[], query: string): ToolEntry[] {
  const all = translateSearch(query).split(/[\s,.;:!?/]+/).filter(Boolean);
  if (!all.length) return [...tools];
  const content = all.filter((w) => !STOP_WORDS.has(w));
  const words = (content.length ? content : all).map(wordForms);
  const phrase = words.map((f) => f[0]).join(" ");
  const priority = quickActions.get(phrase);
  const scored: { tool: ToolEntry; score: number; hits: number; strong: number }[] = [];
  for (const tool of tools) {
    const name = fold(tool.name);
    const keywords = fold(tool.keywords.join(" "));
    const rest = fold(`${tool.description} ${CATEGORY_LABELS[tool.category]} ${tool.formats.input.join(" ")} ${tool.formats.output.join(" ")}`);
    let score = 0;
    let hits = 0;
    let strong = 0;
    for (const forms of words) {
      const exact = forms[0];
      const has = (text: string) => forms.some((f) => text.includes(f));
      let s = 0;
      if (has(name)) s = 10;
      else if (has(keywords)) s = 5;
      else if (has(rest)) s = 1;
      if (s) {
        hits++;
        if (s >= 5) strong++;
        // An exact word beats a forgiven form: "bills" ranks a tool that says "bills" first.
        score += s + (name.includes(exact) || keywords.includes(exact) ? 1 : 0);
      }
    }
    // The query's words in the same order as the name ("pdf to jpg" → "PDF to JPG", not "JPG to PDF").
    if (words.length > 1 && orderedIn(name, words)) score += 3;
    if (name === phrase) score += 5;
    else if (nearTitle(name, content)) {
      // Keep an ordered full match ahead of a near match.
      score = Math.max(score, words.length * 11 + 2.5);
      hits = strong = words.length;
    }
    if (priority) {
      const rank = priority.indexOf(tool.id);
      if (rank >= 0) score += (priority.length - rank) / 10;
    }
    if (hits) scored.push({ tool, score, hits, strong });
  }
  const best = Math.max(0, ...scored.map((s) => s.hits));
  // A partial match must still cover most of the query, so one common word can't flood the results.
  const needed = best === words.length ? best : Math.max(best, Math.floor(words.length / 2) + 1);
  const exact = scored
    // A partial match must also be about the right thing: its matching words in the name or keywords.
    .filter((s) => s.hits >= needed && (s.hits === words.length || s.strong >= needed))
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .map((s) => s.tool);
  if (exact.length || words.length > 6) return exact;
  // Only fall back when ordinary search finds nothing. Every query word must still match;
  // short acronyms and numbers are never guessed, and matches come from names/keywords.
  const dictionary = typoForms.get(tools) ?? new Map<string, string[]>();
  typoForms.set(tools, dictionary);
  const matches = (forms: string[], source: string[]) => source.some(token => {
    let candidates = dictionary.get(token);
    if (!candidates) {
      candidates = wordForms(token);
      dictionary.set(token, candidates);
    }
    return forms.some(f => candidates.some(candidate => oneTypo(f, candidate)));
  });
  const nearby: { tool: ToolEntry; score: number }[] = [];
  for (const tool of tools) {
    const name = fold(tool.name).match(/[a-z0-9]+/g) ?? [];
    const keywords = fold(tool.keywords.join(" ")).match(/[a-z0-9]+/g) ?? [];
    let score = 0;
    for (const forms of words) {
      if (matches(forms, name)) score += 2;
      else if (matches(forms, keywords)) score++;
      else { score = 0; break; }
    }
    if (score) nearby.push({ tool, score });
  }
  return nearby.sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name)).map(x => x.tool);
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
export * from "./compression";
export * from "./release";
export { analyticsEvents, beginToolOperation, createUsage, setUsage, trackCoffeeClick, trackDownload, type AnalyticsEvent, type AnalyticsTool } from "./analytics";
export { umamiUsage } from "./umami";
