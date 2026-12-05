import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "learn",
  formats: { input: [], output: [] }, processing: "Instant, on this device", browserRequirements: [], dependencies: [],
};

export const tools: ToolEntry[] = [
  { ...common, id: "learning-academy", name: "Learning Academy", route: "/learn",
    description: "Original, complete courses with chapters, interactive labs, coding exercises, quizzes, a final assessment, a guided project and interview questions. Progress, notes and bookmarks stay on your device, and a completion record you can print (not an accredited certificate).",
    keywords: ["learn", "course", "courses", "academy", "tutorial", "http", "dns", "api", "rest", "software testing", "qa", "sdet", "manual testing", "quiz", "certificate", "interview questions", "study"],
    formats: { input: [], output: ["md"] },
    knownLimitations: ["Two courses so far: How the Web Works, and Software Testing Fundamentals.", "Completion records are generated on your device: they are not accredited and can't be verified by anyone else.", "Progress is kept only for this visit unless you tick \"Remember my progress on this device\".", "Course text is in English only."] },
  { ...common, id: "free-learning-resources", name: "Free Learning Resources", route: "/learning-resources",
    description: "Reputable free places to learn programming, cloud, networking and more (MIT OpenCourseWare, MDN, the Python tutorial, Pro Git, Kubernetes, freeCodeCamp, Microsoft Learn, AWS Skill Builder, Cisco Networking Academy), each labelled with what is free and what costs money.",
    keywords: ["free courses", "learning resources", "mit ocw", "freecodecamp", "microsoft learn", "aws skill builder", "cisco", "netacad", "mdn", "python", "git", "kubernetes", "certification"],
    processing: "A list built into the site",
    knownLimitations: ["A starting list, not a complete directory. Offers and prices change: check the provider's page."] },
];
