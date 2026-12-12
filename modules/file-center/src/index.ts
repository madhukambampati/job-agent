import type { ToolEntry } from "@platform/core";

export * as invoice from "./invoice/engine";

export const tools: ToolEntry[] = [
  {
    id: "invoice-generator",
    name: "Invoice Generator",
    description: "Create an invoice with searchable currencies, a live preview, line items, tax, discounts, shipping and payments. Download a PDF locally, print or save an editable invoice file.",
    category: "files",
    route: "/invoice-generator",
    keywords: ["invoice", "bill", "billing", "receipt", "quote", "estimate", "gst", "vat", "freelance", "small business", "pdf"],
    formats: { input: ["json", "png", "jpg", "webp"], output: ["pdf", "html", "json", "csv"] },
    processing: "Instant, on this device",
    browserRequirements: [],
    privacy: "local-only",
    offline: true,
    status: "available",
    dependencies: ["Existing PDF tools engine (local export)"],
    knownLimitations: [
      "Does arithmetic only. It doesn't know which taxes apply to you, or the legal invoice requirements in your country: enter your own rates and check local rules.",
      "Direct PDF downloads use picture pages without selectable text or document accessibility. Browser printing may not preserve correct copied text for complex scripts; HTML keeps Unicode text.",
      "Business details are remembered only if you turn on \"Remember my business details on this device\".",
    ],
  },
];
