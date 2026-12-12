export { scanLimits, scanTypes } from "./engine/scan";
import type { ToolEntry } from "@platform/core";
import { moreTools } from "./more-tools";

const common = { privacy: "local-only", offline: true, status: "available", category: "files", processing: "On this device" } as const;

const PDF_LIB = "@cantoo/pdf-lib (MIT)";
const PDFJS = "pdfjs-dist (Apache-2.0)";
const SIGNED = "Any change invalidates a digital signature on the PDF; you are warned when the file is signed.";
const LIMITS = "Up to 200 MB and 2,000 pages per PDF.";
const PASSWORD = "Password-protected PDFs can be used after entering their password; the result is saved without it.";
const RASTER = "Pages turned into pictures lose selectable text, links and form fields, and are not readable by screen readers.";

const IMAGE_INPUT = ["jpg", "jpeg", "png", "webp", "heic", "heif", "avif", "gif", "bmp", "tiff"];

/** Pages that open the images-to-PDF tool for one kind of image. */
export const IMAGES_TO_PDF_PRESETS = [
  { id: "jpg-to-pdf", from: "JPG", input: ["jpg", "jpeg"], keywords: ["jpeg to pdf", "photo to pdf", "scan"] },
  { id: "png-to-pdf", from: "PNG", input: ["png"], keywords: ["screenshot to pdf"] },
  { id: "heic-to-pdf", from: "HEIC", input: ["heic", "heif"], keywords: ["iphone", "apple", "photo to pdf"] },
];

export const PDF_TO_IMAGES_PRESETS = [
  { id: "pdf-to-jpg", to: "JPG", output: "jpg", keywords: ["pdf to jpeg", "pdf to photo"] },
  { id: "pdf-to-png", to: "PNG", output: "png", keywords: ["pdf to picture", "lossless"] },
];

/** "Compress PDF to 200 KB" pages: the compressor with a size limit pre-filled (KB of 1000 bytes). */
export const COMPRESS_PDF_PRESETS = [
  { id: "compress-pdf-to-200kb", label: "200 KB", kb: 200 },
  { id: "compress-pdf-to-1mb", label: "1 MB", kb: 1000 },
];

const COMPRESS_LIMITS = [
  "\"Clean up\" keeps text and links but often saves little: it removes unused and duplicate data only.",
  "\"Pages as pictures\" and \"Fit a size limit\" redraw every page as a JPEG. " + RASTER,
  "Sizes are counted as 1 KB = 1000 bytes and 1 MB = 1000 KB, so the result passes either way a form counts.",
  SIGNED,
  LIMITS,
];

const IMAGES_LIMITS = [
  "JPG and PNG images are placed in the PDF unchanged (no quality loss). Other formats are converted to JPG or PNG first.",
  "Photo rotation from the camera (EXIF orientation) is applied. Other metadata is not copied.",
  "Up to 100 images, 200 MB and 100 megapixels each.",
];

export const tools: ToolEntry[] = [
  {
    ...common, id: "scan-document", name: "Scan Document", route: "/scan-document",
    description: "Turn photos into a cropped, ordered PDF with your camera or saved images.",
    keywords: ["scan document", "scanner", "scan to pdf", "camera", "receipt", "escáner", "مسح ضوئي", "स्कैन", "స్కాన్"],
    formats: { input: IMAGE_INPUT, output: ["pdf"] }, browserRequirements: [], dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["These pages are images. Use PDF OCR to extract text.", "Up to 20 photos, 100 MB total. Each page is saved as JPEG at up to 2,400 pixels on its longest side."],
  },
  {
    ...common, id: "sign-pdf", name: "Sign PDF", route: "/sign-pdf",
    description: "Place a drawn or typed signature on a PDF page.",
    keywords: ["sign", "signature", "e-sign", "esign", "add signature", "firmar", "توقيع", "हस्ताक्षर", "సంతకం"],
    formats: { input: ["pdf"], output: ["pdf"] }, browserRequirements: [], dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["This adds a visible mark only. It does not verify identity or create a digital certificate.", SIGNED, PASSWORD, LIMITS],
  },
  {
    ...common, id: "pdf-watermark-remover", name: "PDF Watermark Repair", route: "/pdf-watermark-remover",
    description: "Replace a selected watermark area on chosen PDF pages using surrounding colours or a clean patch. Preview and save a new PDF locally.",
    keywords: ["watermark remover", "remove watermark", "pdf", "clean patch", "logo removal"],
    formats: { input: ["pdf"], output: ["pdf"] }, browserRequirements: ["Canvas", "Web Workers"], dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["Manual repair estimates pixels; it cannot reconstruct text or detail hidden under a mark. Preview each affected page.", "Processed pages become lossless pictures at up to 150 DPI / 12 megapixels and lose selectable text, links, form fields and screen-reader text. The same percentage area is used on selected pages.", "Up to 200 processed pages and 200 MB of new page images per run; selected areas up to 2 million pixels. Untouched page content is copied; bookmarks, metadata and form fields are not carried over.", PASSWORD, SIGNED, LIMITS],
  },

  {
    ...common,
    id: "merge-pdf",
    name: "Merge PDF",
    description: "Join several PDFs into one, in the order you choose.",
    route: "/merge-pdf",
    keywords: ["merge", "combine", "join", "pdf", "append", "together"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: [],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["Bookmarks (outlines) and form fields are not carried over.", "Links between the files' pages are dropped if they point outside the copied pages.", PASSWORD, SIGNED, "Up to 50 files."],
  },
  {
    ...common,
    id: "split-pdf",
    name: "Split PDF",
    description: "Split a PDF into single pages, every N pages or custom ranges, or extract chosen pages into a new PDF.",
    route: "/split-pdf",
    keywords: ["split", "extract", "pages", "separate", "divide", "pdf", "range"],
    formats: { input: ["pdf"], output: ["pdf", "zip"] },
    browserRequirements: [],
    dependencies: [PDF_LIB, PDFJS, "fflate (ZIP)"],
    knownLimitations: ["Bookmarks and form fields are not carried over.", "Each new file contains only its own pages: nothing from the other pages is left inside it.", PASSWORD, SIGNED, LIMITS],
  },
  {
    ...common,
    id: "organize-pdf",
    name: "Organise PDF Pages",
    description: "Rotate, reorder and remove pages, with thumbnails of every page.",
    route: "/organize-pdf",
    keywords: ["organize", "organise", "rotate", "reorder", "delete pages", "remove pages", "sort", "pdf", "arrange"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["Removed pages are left out of the new file completely, not just hidden.", "Bookmarks and form fields are not carried over.", PASSWORD, SIGNED, LIMITS],
  },
  {
    ...common,
    id: "images-to-pdf",
    name: "Images to PDF",
    description: "Put photos and scans into one PDF, one image per page, in the order you choose.",
    route: "/images-to-pdf",
    keywords: ["images", "photos", "pictures", "scan", "pdf", "convert", "jpg to pdf", "png to pdf", "heic to pdf"],
    formats: { input: IMAGE_INPUT, output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB, "libheif-js (HEIC/HEIF only)"],
    knownLimitations: IMAGES_LIMITS,
  },
  ...IMAGES_TO_PDF_PRESETS.map<ToolEntry>((p) => ({
    ...common,
    id: p.id,
    name: `${p.from} to PDF`,
    description: `Turn ${p.from} images into a PDF, one per page, in the order you choose.`,
    route: `/${p.id}`,
    keywords: [p.id.replaceAll("-", " "), ...p.keywords, "pdf", "convert"],
    formats: { input: p.input, output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB],
    knownLimitations: IMAGES_LIMITS,
    variantOf: "images-to-pdf",
  })),
  {
    ...common,
    id: "pdf-to-images",
    name: "PDF to Images",
    description: "Save PDF pages as JPG or PNG images at the resolution you choose.",
    route: "/pdf-to-images",
    keywords: ["pdf", "images", "jpg", "png", "convert", "pages", "export", "render"],
    formats: { input: ["pdf"], output: ["jpg", "png", "zip"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDFJS, "fflate (ZIP)"],
    knownLimitations: ["Very large pages are rendered at a lower resolution (up to about 36 megapixels per page).", "Fonts not embedded in the PDF are replaced with similar standard fonts.", PASSWORD, LIMITS],
  },
  ...PDF_TO_IMAGES_PRESETS.map<ToolEntry>((p) => ({
    ...common,
    id: p.id,
    name: `PDF to ${p.to}`,
    description: `Save each page of a PDF as a ${p.to} image.`,
    route: `/${p.id}`,
    keywords: [p.id.replaceAll("-", " "), ...p.keywords, "pdf", "convert"],
    formats: { input: ["pdf"], output: [p.output, "zip"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDFJS],
    knownLimitations: ["Very large pages are rendered at a lower resolution.", PASSWORD, LIMITS],
    variantOf: "pdf-to-images",
  })),
  {
    ...common,
    id: "compress-pdf",
    name: "Compress PDF",
    description: "Make a PDF smaller: clean up unused data, turn pages into compressed pictures, or fit a size limit such as 200 KB.",
    route: "/compress-pdf",
    keywords: ["compress", "reduce", "shrink", "smaller", "size", "kb", "mb", "pdf", "optimize", "200kb", "1mb"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: COMPRESS_LIMITS,
  },
  ...COMPRESS_PDF_PRESETS.map<ToolEntry>((p) => ({
    ...common,
    id: p.id,
    name: `Compress PDF to ${p.label}`,
    description: `Make a PDF smaller than ${p.label}, keeping text when possible and the best quality that fits otherwise.`,
    route: `/${p.id}`,
    keywords: ["compress", "pdf", p.label.toLowerCase(), p.label.toLowerCase().replace(" ", ""), "under", "size", "reduce"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: COMPRESS_LIMITS,
    variantOf: "compress-pdf",
  })),
  {
    ...common,
    id: "pdf-page-numbers",
    name: "Add Page Numbers to PDF",
    description: "Number the pages of a PDF, choosing the position, style and first number, and skipping a cover page.",
    route: "/pdf-page-numbers",
    keywords: ["page numbers", "numbering", "pagination", "footer", "pdf", "number pages"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: [],
    dependencies: [PDF_LIB],
    knownLimitations: ["Numbers are drawn in Helvetica on top of the page; they may overlap content that reaches the page edge.", PASSWORD, SIGNED, LIMITS],
  },
  {
    ...common,
    id: "pdf-metadata",
    name: "PDF Metadata Viewer and Remover",
    description: "See a PDF's hidden details (author, software, dates, earlier saved versions) and save a copy without them.",
    route: "/pdf-metadata",
    keywords: ["metadata", "properties", "author", "privacy", "remove", "strip", "clean", "xmp", "pdf", "hidden"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: [],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["Text on the pages themselves is not changed: use Redact PDF to remove it.", "Attachments and form-field values are kept; you are told when there are any.", PASSWORD, SIGNED, LIMITS],
  },
  {
    ...common,
    id: "protect-pdf",
    name: "Protect PDF with a Password",
    description: "Add a password (AES-256) to a PDF, and choose whether printing, copying and editing are allowed.",
    route: "/protect-pdf",
    keywords: ["protect", "password", "encrypt", "lock", "secure", "aes", "pdf"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: [],
    dependencies: [PDF_LIB],
    knownLimitations: ["Printing and copying limits are honoured by most viewers but can't be enforced against someone who has the password.", "A forgotten password can't be recovered.", SIGNED, LIMITS],
  },
  {
    ...common,
    id: "unlock-pdf",
    name: "Unlock PDF",
    description: "Remove the password and restrictions from a PDF you are allowed to unlock. You need its password: nothing is guessed or bypassed.",
    route: "/unlock-pdf",
    keywords: ["unlock", "remove password", "decrypt", "restrictions", "pdf"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: [],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: ["You must know the password that opens the file. Passwords are never guessed or cracked.", "The title, author and other document details are not kept in the unlocked copy (a limitation of the PDF library).", LIMITS],
  },
  {
    ...common,
    id: "redact-pdf",
    name: "Redact PDF",
    description: "Permanently remove names, numbers and other sensitive parts of a PDF: find text or draw boxes, and the content under them is deleted, not just covered. The result is checked.",
    route: "/redact-pdf",
    keywords: ["redact", "redaction", "black out", "hide", "remove text", "censor", "privacy", "sensitive", "pdf"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: [
      "Pages with redactions are redrawn as pictures, so everything under a box is gone. " + RASTER,
      "Find marks whole text runs, which can include neighbouring words, to avoid guessing character widths. Review all boxes. Words inside scanned images or split across runs may need drawn boxes.",
      "Redacted pages use lossless images. The saved file is read back to confirm marked areas render solid black, redacted pages have no text and searched words no longer appear. Review the downloaded PDF before sharing.",
      "Bookmarks, document details and form fields are not carried over.",
      PASSWORD,
      SIGNED,
      LIMITS,
    ],
  },
  {
    ...common,
    id: "txt-to-pdf",
    name: "Text to PDF",
    description: "Turn plain text into a PDF with a standard font, page size and margins.",
    route: "/txt-to-pdf",
    keywords: ["text", "txt", "pdf", "convert", "notes", "plain text"],
    formats: { input: ["txt"], output: ["pdf"] },
    browserRequirements: [],
    dependencies: [PDF_LIB],
    knownLimitations: ["The built-in PDF fonts cover English and Western European languages only. Text in other scripts is refused with a list of the characters; use the browser's Print → Save as PDF for those.", "Up to 5 MB of text."],
  },
  ...moreTools,
];
