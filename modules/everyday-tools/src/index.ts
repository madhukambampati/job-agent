import type { ToolEntry } from "@platform/core";

export * as calculator from "./calculator/engine";
export * as markdown from "./markdown/engine";
export * as regex from "./regex/engine";

const common = { privacy: "local-only", offline: true, status: "available" } as const;

export const tools: ToolEntry[] = [
  {
    ...common,
    id: "scientific-calculator",
    name: "Scientific Calculator Pro",
    description: "Trigonometry, logarithms, powers, roots, factorials, combinations and more, with history, memory and degree or radian mode.",
    category: "everyday",
    route: "/scientific-calculator",
    keywords: ["calculator", "math", "maths", "sin", "cos", "tan", "log", "factorial", "ncr", "npr", "percentage", "scientific"],
    formats: { input: [], output: [] },
    processing: "Instant, on this device",
    browserRequirements: [],
    dependencies: [],
    knownLimitations: [
      "Uses 64-bit floating point: results are shown to 12 significant digits, and integers above 2^53 are approximate.",
      "Factorials above 170! exceed the largest representable number.",
    ],
  },
  {
    ...common,
    id: "regex-tester",
    name: "Regex Tester",
    description: "Test JavaScript regular expressions live: highlighted matches, numbered and named groups, replacement preview and a quick reference.",
    category: "everyday",
    route: "/regex-tester",
    keywords: ["regex", "regexp", "regular expression", "pattern", "match", "replace", "developer"],
    formats: { input: ["txt"], output: [] },
    processing: "Runs in a background worker with a 1.5 second time limit",
    browserRequirements: ["Web Workers"],
    dependencies: [],
    knownLimitations: [
      "Uses your browser's JavaScript regex engine. PCRE, Python and Java syntax differ in places (for example possessive quantifiers and inline flags).",
      "Shows at most 5,000 matches and accepts up to 1,000,000 characters of test text.",
    ],
  },
  {
    ...common,
    id: "markdown-editor",
    name: "Markdown Editor",
    description: "Write Markdown with a live preview, GitHub-style tables and task lists, then save it as .md or a standalone HTML page, or print to PDF.",
    category: "everyday",
    route: "/markdown-editor",
    keywords: ["markdown", "md", "editor", "notes", "readme", "gfm", "preview", "writing", "html"],
    formats: { input: ["md", "markdown", "txt"], output: ["md", "html", "pdf (via print)"] },
    processing: "Instant, on this device",
    browserRequirements: [],
    dependencies: ["micromark", "micromark-extension-gfm"],
    knownLimitations: [
      "Raw HTML in the Markdown is shown as text, not rendered. This is a deliberate safety choice.",
      "Drafts are kept only if you turn on \"Keep draft in this browser\". Browser storage can be cleared by the browser.",
      "PDF output uses your browser's print dialog.",
    ],
  },
];
