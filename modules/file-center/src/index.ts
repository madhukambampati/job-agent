import type { ToolEntry } from "@platform/core";

export * as invoice from "./invoice/engine";

export const tools: ToolEntry[] = [
  {
    id: "invoice-generator",
    name: "Invoice Generator",
    description: "Create a professional invoice with line items, per-line tax rates, discounts, shipping and payments in any currency. Print it to PDF or save it to edit later.",
    category: "files",
    route: "/invoice-generator",
    keywords: ["invoice", "bill", "billing", "receipt", "quote", "estimate", "gst", "vat", "freelance", "small business", "pdf"],
    formats: { input: ["json", "png", "jpg", "webp"], output: ["pdf (via print)", "json", "csv"] },
    processing: "Instant, on this device",
    browserRequirements: [],
    privacy: "local-only",
    offline: true,
    status: "available",
    dependencies: [],
    knownLimitations: [
      "Does arithmetic only. It doesn't know which taxes apply to you, or the legal invoice requirements in your country: enter your own rates and check local rules.",
      "PDF output uses your browser's print dialog (choose \"Save as PDF\").",
      "Business details are remembered only if you turn on \"Remember my business details on this device\".",
    ],
  },
];
