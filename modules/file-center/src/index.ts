import type { ToolEntry } from "@platform/core";

export * as invoice from "./invoice/engine";

const common: Pick<ToolEntry, "privacy" | "offline" | "status" | "browserRequirements" | "dependencies"> = { privacy: "local-only", offline: true, status: "available", browserRequirements: [], dependencies: [] };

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
  {
    id: "quotation-generator", name: "Quotation Generator", route: "/quotation-generator", variantOf: "invoice-generator", category: "files",
    description: "Make a quotation with items, tax and a valid-until date, and download it as a PDF.",
    keywords: ["quote", "quotation", "estimate", "price offer", "కొటేషన్", "कोटेशन"], formats: { input: ["json", "png", "jpg", "webp"], output: ["pdf", "html", "json", "csv"] },
    processing: "Instant, on this device", browserRequirements: [], privacy: "local-only", offline: true, status: "available", dependencies: ["Existing PDF tools engine (local export)"],
    knownLimitations: ["Does arithmetic only. It doesn't know which taxes apply to you or what the law asks for in your country: enter your own rates and check local rules.", "Make papers only for real sales and payments of your own.", "PDF pages are pictures without selectable text. The HTML download keeps the text."],
  },
  {
    id: "purchase-order-generator", name: "Purchase Order Generator", route: "/purchase-order-generator", variantOf: "invoice-generator", category: "files",
    description: "Make a purchase order for a supplier with items, tax and a delivery date, and download it as a PDF.",
    keywords: ["purchase order", "po", "supplier", "order form"], formats: { input: ["json", "png", "jpg", "webp"], output: ["pdf", "html", "json", "csv"] },
    processing: "Instant, on this device", browserRequirements: [], privacy: "local-only", offline: true, status: "available", dependencies: ["Existing PDF tools engine (local export)"],
    knownLimitations: ["Does arithmetic only. It doesn't know which taxes apply to you or what the law asks for in your country: enter your own rates and check local rules.", "Make papers only for real sales and payments of your own.", "PDF pages are pictures without selectable text. The HTML download keeps the text."],
  },
  {
    id: "credit-note-generator", name: "Credit Note Generator", route: "/credit-note-generator", variantOf: "invoice-generator", category: "files",
    description: "Make a credit note for returned goods or an overcharge, and download it as a PDF.",
    keywords: ["credit note", "refund", "return", "credit memo"], formats: { input: ["json", "png", "jpg", "webp"], output: ["pdf", "html", "json", "csv"] },
    processing: "Instant, on this device", browserRequirements: [], privacy: "local-only", offline: true, status: "available", dependencies: ["Existing PDF tools engine (local export)"],
    knownLimitations: ["Does arithmetic only. It doesn't know which taxes apply to you or what the law asks for in your country: enter your own rates and check local rules.", "Make papers only for real sales and payments of your own.", "PDF pages are pictures without selectable text. The HTML download keeps the text."],
  },
  {
    id: "receipt-generator", name: "Receipt Generator", route: "/receipt-generator", variantOf: "invoice-generator", category: "files",
    description: "Make a receipt for money you received, with items and tax, and download it as a PDF.",
    keywords: ["receipt", "payment receipt", "cash receipt", "రసీదు", "रसीद"], formats: { input: ["json", "png", "jpg", "webp"], output: ["pdf", "html", "json", "csv"] },
    processing: "Instant, on this device", browserRequirements: [], privacy: "local-only", offline: true, status: "available", dependencies: ["Existing PDF tools engine (local export)"],
    knownLimitations: ["Does arithmetic only. It doesn't know which taxes apply to you or what the law asks for in your country: enter your own rates and check local rules.", "Make papers only for real sales and payments of your own.", "PDF pages are pictures without selectable text. The HTML download keeps the text."],
  },
  {
    ...common, id: "rental-agreement-generator", name: "Rental Agreement Draft", route: "/rental-agreement-generator", category: "files",
    description: "Fill in a form to get a plain-language house rental agreement, edit any line and save it as PDF.",
    keywords: ["rental agreement", "rent agreement", "lease", "11 months", "tenant", "landlord"],
    formats: { input: [], output: ["pdf"] }, processing: "On this device",
    knownLimitations: ["This is a draft, not legal advice. Rules on stamp duty, registration and notice differ by state and country: have a local lawyer or document writer check it before you sign.", "Written in English only.", "Text uses standard PDF fonts. Telugu, Hindi and similar scripts look right but are saved as pictures, so they can't be searched or copied."],
  },
  {
    ...common, id: "letter-writer", name: "Letter Writer", route: "/letter-writer", category: "files",
    description: "Write leave, bank, resignation, certificate and RTI letters from a short form, then edit and save them as PDF.",
    keywords: ["leave letter", "bank letter", "rti", "resignation letter", "bonafide", "application", "formal letter"],
    formats: { input: [], output: ["pdf", "txt"] }, processing: "On this device",
    knownLimitations: ["Drafts to edit, in English only. Check names, dates and the office's own form before you send one.", "Text uses standard PDF fonts. Telugu, Hindi and similar scripts look right but are saved as pictures, so they can't be searched or copied."],
  },
  {
    ...common, id: "biodata-maker", name: "Marriage Biodata Maker", route: "/biodata-maker", category: "files",
    description: "Make a one-page marriage biodata with a photo, with headings in English, Telugu or Hindi.",
    keywords: ["biodata", "marriage", "matrimony", "shaadi", "పెళ్లి", "బయోడేటా", "बायोडाटा"],
    formats: { input: ["jpg", "png", "webp"], output: ["pdf"] }, processing: "On this device",
    knownLimitations: ["Share it only with people you trust: it holds personal details. Leave out what you don't want to share.", "Text uses standard PDF fonts. Telugu, Hindi and similar scripts look right but are saved as pictures, so they can't be searched or copied."],
  },
  {
    ...common, id: "invitation-maker", name: "Invitation Card Maker", route: "/invitation-maker", category: "files",
    description: "Design wedding, housewarming, birthday and naming ceremony invitations in English, Telugu or Hindi.",
    keywords: ["wedding card", "invitation", "invite", "gruhapravesam", "birthday card", "శుభలేఖ", "शादी कार्ड"],
    formats: { input: [], output: ["png", "pdf"] }, processing: "On this device",
    knownLimitations: ["The text uses the fonts on your device, so it can look a little different on another phone.", "The ready-made Telugu and Hindi wording can be edited. Ask a fluent reader to check it before printing many copies."],
  },
  {
    ...common, id: "exam-seating-plan", name: "Exam Seating Plan", route: "/exam-seating-plan", category: "students",
    description: "Fill exam rooms from class roll numbers, with different classes side by side where possible.",
    keywords: ["seating arrangement", "exam hall", "roll numbers", "invigilator", "school"],
    formats: { input: [], output: ["pdf"] }, processing: "On this device",
    knownLimitations: ["When one class has far more students than the others, some neighbours will be from the same class.", "Text uses standard PDF fonts. Telugu, Hindi and similar scripts look right but are saved as pictures, so they can't be searched or copied."],
  },
  {
    ...common, id: "medicine-schedule", name: "Medicine Schedule", route: "/medicine-schedule", category: "files",
    description: "Print a one-week chart of medicines with a box to tick for each dose.",
    keywords: ["medicine chart", "tablet reminder", "dose chart", "pill schedule", "prescription"],
    formats: { input: [], output: ["pdf"] }, processing: "On this device",
    knownLimitations: ["Prints only what you type. It does not check medicines or doses and does not send reminders. Follow your doctor's prescription.", "Text uses standard PDF fonts. Telugu, Hindi and similar scripts look right but are saved as pictures, so they can't be searched or copied."],
  },
  {
    ...common, id: "create-zip", name: "Create ZIP", route: "/create-zip", category: "files",
    description: "Pack files into one ZIP to send or store.", keywords: ["zip", "compress files", "archive"],
    formats: { input: ["any"], output: ["zip"] }, processing: "On this device", browserRequirements: [], dependencies: ["fflate (MIT)"],
    knownLimitations: ["Up to 1 GB in all. The ZIP has no password; use the File Locker for private files.", "Photos, videos and PDFs hardly get smaller: they are compressed already."],
  },
  {
    ...common, id: "extract-zip", name: "Extract ZIP", route: "/extract-zip", category: "files",
    description: "See what is inside a ZIP and save the files you need.", keywords: ["unzip", "open zip", "extract"],
    formats: { input: ["zip"], output: ["any"] }, processing: "On this device", browserRequirements: [], dependencies: ["fflate (MIT)"],
    knownLimitations: ["RAR, 7z and password-protected ZIP files can't be opened.", "Up to 1 GB and the first 2,000 files. Files are not checked for viruses."],
  },
  {
    ...common, id: "file-locker", name: "File Locker", route: "/file-locker", category: "files",
    description: "Lock any file with a passphrase, and unlock it again.", keywords: ["encrypt file", "password protect", "decrypt", "aes"],
    formats: { input: ["any"], output: ["locked"] }, processing: "On this device", browserRequirements: ["Web Crypto"], dependencies: [],
    knownLimitations: ["Uses AES-256. If you forget the passphrase, nobody can open the file.", "Locked files open only with this tool. The original stays on your device: delete it yourself if you need to.", "Up to 500 MB."],
  },
];
