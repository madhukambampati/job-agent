import type { ToolEntry } from "@platform/core";

// The standalone site is an explicit user destination. Keep the local lab routes available offline.
export const TECHVISUAL_URL = "https://claude-techvisual-master-bui.techvisual.pages.dev/";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "learn",
  formats: { input: [], output: [] }, processing: "Instant, on this device", browserRequirements: [], dependencies: [],
};

export const tools: ToolEntry[] = [
  { ...common, id: "techvisual", name: "TechVisual Labs", route: "/techvisual",
    description: "Interactive, step-by-step simulations of how technology works: a web request through DNS, TCP, TLS and HTTP; load balancing and self-healing replicas; and how language models split text into tokens. Each with failure and recovery scenarios, a quiz and interview questions.",
    keywords: ["techvisual", "visual", "simulation", "dns", "http", "tcp", "tls", "kubernetes", "load balancer", "pods", "self healing", "tokens", "tokenization", "llm", "bpe", "interview", "system design"],
    knownLimitations: ["Simplified teaching models: they don't connect to real networks, clusters or AI models, and real systems have many more details.", "Three labs so far."] },
  { ...common, id: "code-playground", name: "JavaScript Playground", route: "/code-playground",
    description: "Write and run JavaScript in an isolated sandbox with no access to this site's data and no network, stopped automatically after 3 seconds.",
    keywords: ["javascript", "playground", "code", "run code", "sandbox", "repl", "practice", "console", "js"],
    browserRequirements: ["Web Workers"],
    knownLimitations: ["JavaScript only.", "No network, no DOM, no eval and no imports inside the sandbox.", "Runs are stopped after 3 seconds and 500 lines of output.", "Code isn't saved."] },
];
