import type { ToolEntry } from "@platform/core";
import { STANDARDS } from "./engine/standards";

/** The countries with built-in standards, in the order they are listed. */
export const STANDARD_COUNTRIES = [...new Set(STANDARDS.map((s) => s.country))];

const common = { privacy: "local-only", offline: true, status: "available", category: "government", processing: "On this device" } as const;

const SOURCED = "Only requirements read on the issuing authority's own page are built in, each linked with the date it was checked. Requirements change: check the source before submitting.";

export const tools: ToolEntry[] = [
  {
    ...common,
    id: "government-standards",
    name: "Official Photo and Document Requirements",
    description: `Passport photo and upload requirements from official sources (${STANDARD_COUNTRIES.join(", ")}), with links to check them.`,
    route: "/government-standards",
    keywords: ["passport", "photo", "requirements", "standards", "visa", "government", "size", "specification", "official"],
    formats: { input: [], output: [] },
    browserRequirements: [],
    dependencies: [],
    knownLimitations: [SOURCED, "Exam and other form requirements are not built in, because they change with each notice: enter them in the tools as \"My own requirement\"."],
  },
  {
    ...common,
    id: "passport-photo",
    name: "Passport and Application Photo Maker",
    description: "Crop and size a photo for a passport or application form, check the file, and make a print sheet. Photos are never retouched.",
    route: "/passport-photo",
    keywords: ["passport photo", "photo", "35x45", "2x2", "visa photo", "application photo", "crop", "print sheet", "exam photo"],
    formats: { input: ["jpg", "png", "heic", "webp", "avif"], output: ["jpg"] },
    browserRequirements: ["Canvas"],
    dependencies: ["libheif-js (HEIC/HEIF only)"],
    knownLimitations: [
      SOURCED,
      "Only crops and resizes. Backgrounds, faces and lighting are never edited, because passport authorities reject edited photos.",
      "Checks the file (size, pixels, shape) and estimates whether the background is plain and light. Pose, expression, glasses and how recent the photo is are for you to check.",
      "For the UK digital and US online photos, the authority crops the photo itself, so the tool only checks the original file.",
      "Print sheets are exact only when printed at 100% (actual size).",
    ],
  },
  {
    ...common,
    id: "signature-resizer",
    name: "Signature Resizer for Forms",
    description: "Turn a photo of your signature into the file a form asks for: cropped to the ink, clean white paper, exact pixels and file size.",
    route: "/signature-resizer",
    keywords: ["signature", "resize", "kb", "form", "exam", "application", "scan", "sign", "crop"],
    formats: { input: ["jpg", "png", "heic", "webp"], output: ["jpg"] },
    browserRequirements: ["Canvas"],
    dependencies: [],
    knownLimitations: [
      "Works best with dark ink on plain white paper in even light. Shadows across the signature may be kept as ink.",
      "The signature is fitted without stretching; any spare space is white.",
      "Enter the size from your form's notice: no exam values are built in, because they change.",
    ],
  },
  {
    ...common,
    id: "document-checker",
    name: "Upload Requirement Checker",
    description: "Check photos, signatures, scans and PDFs against a form's requirements (type, KB, pixels, DPI, pages) before you upload.",
    route: "/document-checker",
    keywords: ["check", "validate", "upload", "kb", "dpi", "pixels", "pages", "pdf", "document", "form", "requirements"],
    formats: { input: ["jpg", "png", "heic", "webp", "pdf"], output: [] },
    browserRequirements: [],
    dependencies: ["@cantoo/pdf-lib (PDF page count)"],
    knownLimitations: ["Checks measurable properties only, not what a document says.", "The file type is detected from its content, not its name.", "Up to 20 files at a time."],
  },
];
