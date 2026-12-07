import type { ToolEntry } from "@platform/core";

export { PACKS, OCR_ENGINE, OCR_LANGS, type ModelPack, type ModelFile, type OcrLang } from "./models";

const OCR_LIMITS = [
  "Reads printed text. Handwriting, very small or blurred text, and complex layouts (tables, columns) come out with mistakes: always check the result.",
  "Languages: English, Hindi and Telugu. Tick only the ones in the document.",
  "Needs a one-time download of the engine and each language model (shown with sizes before anything downloads). Models stay in this browser until you remove them on the Private AI models page.",
];

export const tools: ToolEntry[] = [
  {
    id: "image-to-text",
    name: "Image to Text (OCR)",
    description: "Copy the text out of photos and scans of printed documents, in English, Hindi or Telugu, on your device.",
    category: "files",
    route: "/image-to-text",
    keywords: ["ocr", "image to text", "photo to text", "extract text", "scan", "text recognition", "tesseract", "hindi ocr", "telugu ocr", "copy text from image"],
    formats: { input: ["jpg", "png", "webp", "heic", "bmp", "gif", "tiff"], output: ["txt"] },
    privacy: "local-only",
    offline: true,
    status: "available",
    processing: "On this device, in a background worker, with a downloaded model",
    browserRequirements: ["WebAssembly", "Web Workers", "Cache Storage"],
    dependencies: ["tesseract.js", "tesseract.js-core"],
    knownLimitations: [...OCR_LIMITS, "Up to 20 images at a time; images larger than 4000 px on a side are scaled down first."],
  },
  {
    id: "pdf-ocr",
    name: "Scanned PDF to Text (OCR)",
    description: "Recognise the text in a scanned PDF, page by page, on your device. Pages that already contain text are copied exactly.",
    category: "files",
    route: "/pdf-ocr",
    keywords: ["ocr pdf", "scanned pdf", "pdf to text", "extract text from scanned pdf", "searchable", "tesseract"],
    formats: { input: ["pdf"], output: ["txt"] },
    privacy: "local-only",
    offline: true,
    status: "available",
    processing: "On this device: pages are drawn by pdf.js and read by Tesseract",
    browserRequirements: ["WebAssembly", "Web Workers", "Cache Storage"],
    dependencies: ["tesseract.js", "tesseract.js-core", "pdfjs-dist"],
    knownLimitations: [...OCR_LIMITS, "Up to 50 pages, drawn at 200 dpi. The output is plain text; it does not yet add a searchable text layer to the PDF."],
  },
  {
    id: "ai-models",
    name: "Private AI Models",
    description: "See what this device supports, which on-device models are stored, how much space they use, and remove them.",
    category: "ai",
    route: "/ai-models",
    keywords: ["ai models", "storage", "remove models", "cache", "private ai", "on-device"],
    formats: { input: [], output: [] },
    privacy: "local-only",
    offline: true,
    status: "available",
    processing: "Reads this browser's storage only",
    browserRequirements: [],
    dependencies: [],
    knownLimitations: ["Shows models stored by this site in this browser only. Clearing the browser's site data removes them too."],
  },
];
