export { scanLimits, scanTypes } from "./engine/scan";
import type { ToolEntry } from "@platform/core";
import { COPY_PASSWORD as PASSWORD, moreTools } from "./more-tools";

const common = { privacy: "local-only", offline: true, status: "available", category: "files", processing: "On this device" } as const;

const PDF_LIB = "@cantoo/pdf-lib (MIT)";
const PDFJS = "pdfjs-dist (Apache-2.0)";
const SIGNED = "Any change invalidates a digital signature on the PDF; you are warned when the file is signed.";
const LIMITS = "Up to 200 MB and 2,000 pages per PDF.";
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

/** What every tool that lays text out again shares. */
const REFLOW = [
  "Fonts are replaced with similar standard ones, so line and page breaks differ from the original.",
  "Telugu, Hindi, Arabic and other scripts the standard PDF fonts don't cover are placed as pictures of the words. They print sharply but can't be searched or copied.",
  "Up to 100 MB per file, 20 files at a time and 2,000 pages per PDF.",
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
  PASSWORD,
  SIGNED,
  LIMITS,
];

const IMAGES_LIMITS = [
  "JPG and PNG images keep their original image quality. Other formats are converted to JPG or PNG first.",
  "Camera rotation is applied to the page. The PDF excludes photo EXIF details such as GPS location, camera and author.",
  "TIFF files must contain one page. Save each page of a scan as a separate image first.",
  "Up to 100 images, 200 MB and 100 megapixels each.",
];

import { enabled } from "@platform/core";
const catalog: ToolEntry[] = [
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
    knownLimitations: [SIGNED, PASSWORD, LIMITS],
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
    knownLimitations: ["Text and images on pages stay intact. Do not use this tool to conceal sensitive content.", "Attachments and form-field values are kept; you are told when there are any.", PASSWORD, SIGNED, LIMITS],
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
    description: "Black out selected areas of a PDF on your device. Find text or draw boxes, then save a checked image-only copy.",
    route: "/redact-pdf",
    keywords: ["redact", "redaction", "black out", "hide", "remove text", "censor", "privacy", "sensitive", "pdf"],
    formats: { input: ["pdf"], output: ["pdf"] },
    browserRequirements: ["Canvas"],
    dependencies: [PDF_LIB, PDFJS],
    knownLimitations: [
      "Every page is rebuilt from a lossless image. The content under each box is overwritten before saving. " + RASTER,
      "Find marks whole text runs, which can include neighbouring words, to avoid guessing character widths. Review all boxes. Words inside scanned images or split across runs may need drawn boxes.",
      "The saved copy is checked for text layers and black marks. Visible information outside a box can still be read. Check every page before sharing. Lower the DPI or split large documents if rendering exceeds 16 megapixels per page or 60 megapixels in total.",
      "The preview omits annotations and form fields. The export also drops bookmarks, attachments and original document details.",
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
  {
    ...common, id: "word-to-pdf", name: "Word to PDF", route: "/word-to-pdf",
    description: "Convert Word documents (.docx) to PDF on your device. Keeps headings, lists, tables, pictures, links, headers, footers and page numbers.",
    keywords: ["word to pdf", "docx to pdf", "convert word", "doc to pdf", "docx", "word", "resume to pdf", "letter", "microsoft word", "వర్డ్", "वर्ड"],
    formats: { input: ["docx"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: [
      "Fonts are replaced with similar standard ones, so line and page breaks can differ from Word. Check the PDF before you send it.",
      "Telugu, Hindi, Arabic and other scripts the standard PDF fonts don't cover are placed as pictures of the words. They print sharply but can't be searched or copied.",
      "Columns become one column. Text boxes move into the text. Charts, SmartArt, drawn shapes, comments and EMF or WMF pictures are left out. Equations become plain text.",
      "Works with .docx files, not the older .doc format or password-protected documents. Up to 50 MB per file and 20 files at a time.",
    ],
  },
  {
    ...common, id: "chat-to-pdf", name: "WhatsApp Chat to PDF", route: "/chat-to-pdf",
    description: "Turn a chat you exported from WhatsApp into a tidy PDF with dates, names and photos. Pick dates and hide phone numbers.",
    keywords: ["whatsapp", "chat to pdf", "export chat", "whatsapp pdf", "print chat", "conversation", "వాట్సాప్", "व्हाट्सएप"],
    formats: { input: ["txt", "zip"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: [
      "Use only your own chats, and get the other person's agreement before you share them. The PDF is not proof that a message is genuine: exported text can be edited.",
      "Reads the .txt or .zip made by Export chat in the app. Photos show when they are in the ZIP; videos, voice notes and stickers are listed by name.",
      "Not connected to or approved by WhatsApp. WhatsApp is a trademark of its owner.",
    ],
  },
  {
    ...common, id: "powerpoint-to-pdf", name: "PowerPoint to PDF", route: "/powerpoint-to-pdf", variantOf: "file-to-pdf",
    description: "Turn PowerPoint slides (.pptx) into a PDF, one page per slide.",
    keywords: ["pptx to pdf", "ppt to pdf", "slides to pdf", "presentation", "powerpoint", "స్లైడ్లు", "स्लाइड"], formats: { input: ["pptx"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: ["Charts, shadows, glows, 3D effects, animations and slide notes are left out. Hidden slides are skipped. Videos become a still picture.", "Text uses built-in PDF fonts close to yours, so line breaks can shift a little. Check each slide.", "The older .ppt format isn't supported: save it as .pptx first."],
  },
  {
    ...common, id: "fill-pdf-form", name: "Fill PDF Form", route: "/fill-pdf-form",
    description: "Type into a PDF form's fields, tick its boxes and save it.",
    keywords: ["pdf form", "fill form", "form filler", "application form", "acroform", "ఫారం", "फॉर्म"], formats: { input: ["pdf"], output: ["pdf"] }, dependencies: [PDF_LIB, PDFJS], browserRequirements: ["Canvas"],
    knownLimitations: ["Works with PDFs that have real form fields. For a scan or a printed form, use Annotate PDF.", "Fields can hold only Latin letters. Forms made with Adobe LiveCycle (XFA) may not open, and calculations in a form don't run.", "Any change invalidates a digital signature on the PDF.", "Up to 200 MB and 2,000 pages per PDF."],
  },
  {
    ...common, id: "annotate-pdf", name: "Annotate PDF", route: "/annotate-pdf",
    description: "Write on a PDF: add text, highlights, boxes, lines, arrows and pen marks.",
    keywords: ["write on pdf", "edit pdf", "add text to pdf", "highlight pdf", "draw on pdf", "mark up", "comment"], formats: { input: ["pdf"], output: ["pdf"] }, dependencies: [PDF_LIB, PDFJS], browserRequirements: ["Canvas"],
    knownLimitations: ["Marks become part of the page. Text already in the PDF can't be changed.", "A box or highlight doesn't hide what is under it. Use Redact PDF to remove private details.", "Telugu, Hindi and other non-Latin text is added as a picture of the words.", "Any change invalidates a digital signature on the PDF.", "Up to 200 MB and 2,000 pages per PDF."],
  },
  {
    ...common, id: "delete-blank-pdf-pages", name: "Delete Blank PDF Pages", route: "/delete-blank-pdf-pages",
    description: "Find empty pages in a PDF or scan, check them and delete them.",
    keywords: ["blank pages", "empty pages", "remove blank", "scan"], formats: { input: ["pdf"], output: ["pdf"] }, dependencies: [PDF_LIB, PDFJS], browserRequirements: ["Canvas"],
    knownLimitations: ["Very faint writing can look blank, so check each page before you delete it.", "Bookmarks and form fields are not carried over.", "Any change invalidates a digital signature on the PDF.", "Up to 200 MB and 2,000 pages per PDF."],
  },
  {
    ...common, id: "change-pdf-password", name: "Change PDF Password", route: "/change-pdf-password", variantOf: "protect-pdf",
    description: "Open a PDF with its current password and save it with a new one.",
    keywords: ["change password", "new password", "pdf password", "encrypt"], formats: { input: ["pdf"], output: ["pdf"] }, dependencies: [PDF_LIB, PDFJS], browserRequirements: ["Canvas"],
    knownLimitations: ["You need the current password: Toolkit can't guess or break one.", "Copies you shared before keep the old password.", "Any change invalidates a digital signature on the PDF.", "Up to 200 MB and 2,000 pages per PDF."],
  },
  {
    ...common, id: "file-to-pdf", name: "File to PDF", route: "/file-to-pdf",
    description: "Convert books, documents, web pages, spreadsheets and comics to PDF on your device: EPUB, Word, PowerPoint, ODT, RTF, HTML, Markdown, text, Excel, CSV and CBZ.",
    keywords: ["convert to pdf", "file to pdf", "any file to pdf", "document to pdf", "make pdf", "ebook", "PDFగా మార్చు", "पीडीएफ बनाएं"],
    formats: { input: ["epub", "docx", "pptx", "odt", "rtf", "html", "md", "txt", "xlsx", "csv", "cbz"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)", "marked (MIT)", "read-excel-file (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: [
      "Copy-protected (DRM) books, Kindle files and password-protected documents are refused. Convert only files you own or have permission to use.",
      ...REFLOW,
      "Not supported: the older .doc, .xls and .ppt formats, and .cbr comics.",
    ],
  },
  {
    ...common, id: "epub-to-pdf", name: "EPUB to PDF", route: "/epub-to-pdf", variantOf: "file-to-pdf",
    description: "Convert EPUB books without copy protection to PDF, with chapters, pictures, working links and bookmarks. Pick the page and text size.",
    keywords: ["epub to pdf", "ebook to pdf", "book", "epub", "ఈబుక్", "ईबुक"],
    formats: { input: ["epub"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: [
      "Copy-protected (DRM) books and Kindle files are refused. Convert only books you own or have permission to use.",
      "Books with a fixed page design, such as some picture books, keep their text and pictures but not the exact layout. Sound, video and scripts are left out.",
      ...REFLOW,
    ],
  },
  {
    ...common, id: "html-to-pdf", name: "HTML to PDF", route: "/html-to-pdf", variantOf: "file-to-pdf",
    description: "Turn saved .html pages into clean, readable PDFs.",
    keywords: ["html to pdf", "web page to pdf", "htm"], formats: { input: ["html"], output: ["pdf"] }, dependencies: [PDF_LIB], browserRequirements: ["Canvas"],
    knownLimitations: ["Makes a simple reading layout, not a copy of the page on screen. Scripts don't run, and linked pictures and style files aren't fetched. For an exact copy, use Print in your browser.", ...REFLOW],
  },
  {
    ...common, id: "markdown-to-pdf", name: "Markdown to PDF", route: "/markdown-to-pdf", variantOf: "file-to-pdf",
    description: "Turn Markdown (.md) files into PDFs with headings, lists, tables, code and links.",
    keywords: ["markdown to pdf", "md to pdf", "readme"], formats: { input: ["md"], output: ["pdf"] }, dependencies: [PDF_LIB, "marked (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: ["Linked pictures aren't fetched, and maths and diagram code stays as text.", ...REFLOW],
  },
  {
    ...common, id: "odt-to-pdf", name: "ODT to PDF", route: "/odt-to-pdf", variantOf: "file-to-pdf",
    description: "Convert LibreOffice and OpenOffice documents (.odt) to PDF.",
    keywords: ["odt to pdf", "libreoffice", "openoffice", "opendocument"], formats: { input: ["odt"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: ["Columns become one column, and text boxes move into the text. Drawn shapes, comments and some charts and equations are left out.", ...REFLOW],
  },
  {
    ...common, id: "rtf-to-pdf", name: "RTF to PDF", route: "/rtf-to-pdf", variantOf: "file-to-pdf",
    description: "Convert Rich Text (.rtf) documents to PDF.",
    keywords: ["rtf to pdf", "rich text", "wordpad", "textedit"], formats: { input: ["rtf"], output: ["pdf"] }, dependencies: [PDF_LIB], browserRequirements: ["Canvas"],
    knownLimitations: ["Drawn shapes, comments, and EMF or WMF pictures are left out. Table borders are drawn as thin grey lines.", ...REFLOW],
  },
  {
    ...common, id: "excel-to-pdf", name: "Excel to PDF", route: "/excel-to-pdf", variantOf: "file-to-pdf",
    description: "Turn Excel and CSV files into PDF tables. Wide sheets turn sideways and headings repeat.",
    keywords: ["excel to pdf", "xlsx to pdf", "csv to pdf", "spreadsheet to pdf"], formats: { input: ["xlsx", "xlsm", "csv", "tsv"], output: ["pdf"] }, dependencies: [PDF_LIB, "read-excel-file (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: ["Prints the saved values in a plain table. Colours, charts, pictures, merged cells and number formats such as currency signs are left out.", "Up to 200,000 cells per file. The old .xls format isn't supported.", ...REFLOW],
  },
  {
    ...common, id: "cbz-to-pdf", name: "CBZ to PDF", route: "/cbz-to-pdf", variantOf: "file-to-pdf",
    description: "Turn CBZ comics into PDFs, one picture per page.",
    keywords: ["cbz to pdf", "comic to pdf", "manga"], formats: { input: ["cbz"], output: ["pdf"] }, dependencies: [PDF_LIB, "fflate (MIT)"], browserRequirements: ["Canvas"],
    knownLimitations: ["Only .cbz (ZIP) comics open. Unpack .cbr (RAR) files first.", "Convert only comics you own or have permission to use. Up to 100 MB per file."],
  },
  {
    ...common, id: "compare-pdf", name: "Compare PDFs", route: "/compare-pdf",
    description: "Compare two PDFs side by side. Highlight visual changes in text, images and layout and jump between changed pages.",
    keywords: ["compare pdf", "pdf comparison", "pdf diff", "differences", "highlights", "versions", "changes"],
    formats: { input: ["pdf"], output: [] }, dependencies: [PDFJS], browserRequirements: [],
    knownLimitations: ["Compares up to 100 pages per file in page order. An inserted page can shift later comparisons.", "Compares rendered pages at screen resolution. Very fine detail, hidden data, links and metadata may differ even if the pages look identical."],
  },
  ...moreTools,
];

export const tools = catalog.filter(tool => enabled(tool.id));
