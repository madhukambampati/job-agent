import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "students",
  formats: { input: [], output: [] }, processing: "Instant, on this device", browserRequirements: [], dependencies: [],
};

export const tools: ToolEntry[] = [
  { ...common, id: "gpa-calculator", name: "GPA and CGPA Calculator", route: "/gpa-calculator",
    description: "Credit-weighted GPA on your institution's own grade scale (start from a 4-point or 10-point example and edit it), CGPA across terms, and a percentage using your institution's published multiplier.",
    keywords: ["gpa", "cgpa", "sgpa", "grade point", "credits", "semester", "college", "university", "percentage", "cpi", "spi"],
    knownLimitations: ["Only as accurate as the grade scale you enter: check it against your institution's official table.", "Repeated courses, pass/fail and audit courses follow institution rules; leave them out or enter them as your rules say."] },
  { ...common, id: "grade-calculator", name: "Grade Calculator", route: "/grade-calculator",
    description: "Your weighted course grade so far, and the mark you need on the remaining assessments to reach a target.",
    keywords: ["grade", "final exam", "weighted", "marks", "what do i need", "course grade", "assessment"],
    knownLimitations: ["Assumes marks combine as a weighted average of percentages. Curves, caps and minimum-pass rules are not applied."] },
  { ...common, id: "attendance-calculator", name: "Attendance Calculator", route: "/attendance-calculator",
    description: "Your attendance percentage, how many classes in a row you need to reach a minimum such as 75%, or how many you can miss and stay above it.",
    keywords: ["attendance", "75%", "bunk", "classes", "minimum attendance", "lectures", "percentage"],
    knownLimitations: ["Counts every class equally; your institution may weight labs or excuse leave differently."] },
  { ...common, id: "pomodoro-timer", name: "Pomodoro Focus Timer", route: "/pomodoro-timer",
    description: "Focus sessions with short and long breaks, adjustable lengths, an optional sound, and the time left shown in the tab title.",
    keywords: ["pomodoro", "timer", "focus", "study", "break", "productivity", "concentration"],
    browserRequirements: [], knownLimitations: ["Browsers may delay sounds in background tabs; the time itself stays correct."] },
  { ...common, id: "flashcards", name: "Flashcards", route: "/flashcards",
    description: "Make flashcards, import them from a list or CSV, and study with spaced repetition (Leitner boxes). Export them as TSV. Kept only if you choose to remember them.",
    keywords: ["flashcards", "flash cards", "study", "revision", "memorise", "spaced repetition", "leitner", "anki", "quiz"],
    formats: { input: ["txt", "csv", "tsv"], output: ["tsv"] },
    knownLimitations: ["Text only (no images or audio).", "Up to 5,000 cards.", "Not saved unless you tick \"Remember my cards on this device\"."] },
  { ...common, id: "citation-generator", name: "Citation Generator (APA and MLA)", route: "/citation-generator",
    description: "Format references for books, journal articles and web pages in APA 7th or MLA 9th edition, copy them with italics, and build a sorted reference list.",
    keywords: ["citation", "reference", "bibliography", "apa", "mla", "works cited", "cite", "essay", "assignment"],
    knownLimitations: ["Covers books, journal articles and web pages only.", "Cannot detect proper nouns for APA sentence case; check capitalisation.", "Does not look up details online: you type them in."] },
  { ...common, id: "student-resources", name: "Scholarships and Free Student Resources", route: "/student-resources",
    description: "Official government and non-profit scholarship programmes (India, UK, US, Germany, Canada, Australia, Europe) and free courses and software for students, each linked to its source with the date checked.",
    keywords: ["scholarship", "scholarships", "funding", "study abroad", "chevening", "fulbright", "daad", "commonwealth", "erasmus", "nsp", "swayam", "nptel", "free software", "student discount", "certifications"],
    processing: "A list built into the site", knownLimitations: ["A starting list, not a complete database. Deadlines are not copied because they change each year: follow the official link."] },
];
