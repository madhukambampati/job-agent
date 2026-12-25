import type { LucideIcon } from "lucide-react";
import {
  AudioLines, BookOpen, Briefcase, Calculator, FileText, GraduationCap, Image, Landmark, Mic, Plane, ScanText, Sparkles, Video, Wallet, Wrench, FileType2, Braces, Table2, Type, ShieldCheck,
} from "lucide-react";
import { enabled, type ToolEntry } from "@platform/core";
import type { MessageKey } from "@/i18n";
import { DEV_GROUPS } from "@platform/dev-tools";
import { careerKitLive, techVisualLive } from "./products";

/**
 * Quick-tool groups shown on the home page and as filters on All Tools. A group lists real tools
 * (matched by id or module category); groups with `soon` are planned and shown as "Coming soon",
 * never as links.
 */
export interface ToolGroup {
  id: string;
  icon: LucideIcon;
  title: MessageKey;
  blurb: MessageKey;
  /** Tailwind classes for the icon tile. */
  tone: string;
  match?: (t: ToolEntry) => boolean;
  soon?: boolean;
}

const ids = (...list: string[]) => (t: ToolEntry) => list.includes(t.id) || (t.variantOf !== undefined && list.includes(t.variantOf));
const IMAGE = ["image-converter", "image-compressor", "compress-image-to-size", "image-resizer", "image-cropper", "rotate-flip-image", "image-metadata", "image-dimensions-dpi", "file-inspector", "batch-file-renamer", "grayscale-image", "invert-image", "sepia-image", "adjust-image", "blur-image", "sharpen-image", "pixelate-image", "add-border-to-image", "square-image", "round-image-corners", "remove-background-color", "add-text-to-image", "photo-filters", "meme-maker", "add-logo-to-image", "image-to-ascii", "split-image-grid", "favicon-generator", "image-to-base64", "image-color-palette", "image-color-picker"];
const PDF = ["scan-document", "sign-pdf", "fill-pdf-form", "annotate-pdf", "merge-pdf", "split-pdf", "organize-pdf", "images-to-pdf", "pdf-to-images", "compress-pdf", "pdf-page-numbers", "pdf-metadata", "protect-pdf", "unlock-pdf", "redact-pdf", "file-to-pdf", "word-to-pdf", "chat-to-pdf", "txt-to-pdf", "delete-pdf-pages", "delete-blank-pdf-pages", "rotate-pdf", "reverse-pdf", "duplicate-pdf-pages", "extract-odd-even-pages", "interleave-pdf", "watermark-pdf", "pdf-header-footer", "add-date-to-pdf", "bates-numbering", "n-up-pdf", "pdf-booklet", "resize-pdf", "pdf-margins", "crop-pdf", "inspect-pdf", "pdf-to-text", "pdf-word-counter", "pdf-to-html", "flatten-pdf", "extract-pdf-images", "pdf-viewer", "compare-pdf"].filter(enabled);
const DOCS = ["create-zip", "extract-zip", "file-locker", "invoice-generator", "quotation-generator", "purchase-order-generator", "credit-note-generator", "receipt-generator", "letter-writer", "rent-receipt-generator", "rental-agreement-generator", "biodata-maker", "invitation-maker", "certificate-maker", "id-card-maker", "medicine-schedule", "markdown-editor", "word-counter", "text-cleaner", "text-compare", "regex-tester"];
const EVERYDAY = ["qr-code-generator", "qr-code-scanner", "wifi-qr-code", "contact-qr-code", "upi-qr-code", "barcode-generator", "scientific-calculator", "percentage-calculator", "date-calculator", "stopwatch", "countdown-timer", "calendar-event-generator", "unit-converter", "password-generator", ...DEV_GROUPS.everyday];
const AUDIO = ["audio-studio", "audio-converter", "tone-generator", "noise-generator", "metronome"];
const RECORDING = ["voice-recorder", "screen-recorder"];
const VIDEO = ["video-studio", "video-tools"];
const LEARN = ["learning-academy", "free-learning-resources", "techvisual", "code-playground", "python-playground", "sql-playground"];

const groups: ToolGroup[] = [
  { id: "image", icon: Image, title: "group.image", blurb: "group.image.blurb", tone: "bg-accent text-accent-foreground", match: ids(...IMAGE) },
  { id: "pdf", icon: FileType2, title: "group.pdf", blurb: "group.pdf.blurb", tone: "bg-accent text-accent-foreground", match: ids(...PDF) },
  { id: "documents", icon: FileText, title: "group.documents", blurb: "group.documents.blurb", tone: "bg-accent text-accent-foreground", match: ids(...DOCS) },
  { id: "government", icon: Landmark, title: "group.government", blurb: "group.government.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "government" },
  { id: "students", icon: GraduationCap, title: "group.students", blurb: "group.students.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "students" },
  { id: "finance", icon: Wallet, title: "group.finance", blurb: "group.finance.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "finance" },
  { id: "developer", icon: Braces, title: "group.developer", blurb: "group.developer.blurb", tone: "bg-accent text-accent-foreground", match: ids(...DEV_GROUPS.developer) },
  { id: "data", icon: Table2, title: "group.data", blurb: "group.data.blurb", tone: "bg-accent text-accent-foreground", match: ids(...DEV_GROUPS.data, "excel-converter") },
  { id: "text", icon: Type, title: "group.text", blurb: "group.text.blurb", tone: "bg-accent text-accent-foreground", match: ids(...DEV_GROUPS.text) },
  { id: "security", icon: ShieldCheck, title: "group.security", blurb: "group.security.blurb", tone: "bg-accent text-accent-foreground", match: ids(...DEV_GROUPS.security, "password-generator") },
  { id: "everyday", icon: Calculator, title: "group.everyday", blurb: "group.everyday.blurb", tone: "bg-accent text-accent-foreground", match: ids(...EVERYDAY) },
  { id: "learn", icon: BookOpen, title: "group.learn", blurb: techVisualLive ? "group.learn.blurb" : "group.learn.coursesBlurb", tone: "bg-accent text-accent-foreground", match: ids(...LEARN) },
  { id: "careers", icon: Briefcase, title: "group.careers", blurb: "group.careers.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "careers" },
  { id: "abroad", icon: Plane, title: "group.abroad", blurb: "group.abroad.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "move-abroad" },
  { id: "create", icon: Wrench, title: "group.create", blurb: "group.create.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "create" && !AUDIO.includes(t.id) && !RECORDING.includes(t.id) && !ids(...VIDEO)(t) },
  { id: "video", icon: Video, title: "group.video", blurb: "group.video.blurb", tone: "bg-accent text-accent-foreground", match: ids(...VIDEO) },
  { id: "audio", icon: AudioLines, title: "group.audio", blurb: "group.audio.blurb", tone: "bg-accent text-accent-foreground", match: ids(...AUDIO) },
  { id: "recording", icon: Mic, title: "group.recording", blurb: "group.recording.blurb", tone: "bg-accent text-accent-foreground", match: ids(...RECORDING) },
  { id: "ocr", icon: ScanText, title: "group.ocr", blurb: "group.ocr.blurb", tone: "bg-accent text-accent-foreground", match: ids("image-to-text", "pdf-ocr") },
  { id: "ai", icon: Sparkles, title: "group.ai", blurb: "group.ai.blurb", tone: "bg-accent text-accent-foreground", match: (t) => t.category === "ai" },
];

export const GROUPS = groups.filter((g) => g.id !== "careers" || careerKitLive);
export const groupById = (id: string | undefined) => GROUPS.find((g) => g.id === id && !g.soon);

/** The first live group a tool belongs to (for breadcrumbs). */
export const groupOf = (t: ToolEntry) => GROUPS.find((g) => !g.soon && g.match?.(t));
