import type { LucideIcon } from "lucide-react";
import {
  Eraser, AudioLines, BookOpen, Briefcase, Calculator, FileText, GraduationCap, Image, Landmark, Mic, Plane, ScanText, Sparkles, Video, Wallet, Wrench, FileType2, Braces, Table2, Type, ShieldCheck,
} from "lucide-react";
import type { ToolEntry } from "@platform/core";
import type { MessageKey } from "@/i18n";
import { DEV_GROUPS } from "@platform/dev-tools";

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
const IMAGE = ["image-watermark-remover", "image-converter", "image-compressor", "compress-image-to-size", "image-resizer", "image-cropper", "rotate-flip-image", "image-metadata", "image-dimensions-dpi", "file-inspector", "grayscale-image", "invert-image", "sepia-image", "adjust-image", "blur-image", "sharpen-image", "pixelate-image", "add-border-to-image", "square-image", "round-image-corners", "remove-background-color", "add-text-to-image", "split-image-grid", "favicon-generator", "image-to-base64", "image-color-palette", "image-color-picker"];
const PDF = ["pdf-watermark-remover", "merge-pdf", "split-pdf", "organize-pdf", "images-to-pdf", "pdf-to-images", "compress-pdf", "pdf-page-numbers", "pdf-metadata", "protect-pdf", "unlock-pdf", "redact-pdf", "txt-to-pdf", "delete-pdf-pages", "rotate-pdf", "reverse-pdf", "duplicate-pdf-pages", "extract-odd-even-pages", "interleave-pdf", "watermark-pdf", "pdf-header-footer", "add-date-to-pdf", "bates-numbering", "n-up-pdf", "pdf-booklet", "resize-pdf", "pdf-margins", "crop-pdf", "inspect-pdf", "pdf-to-text", "pdf-word-counter", "pdf-to-html", "flatten-pdf", "extract-pdf-images", "pdf-viewer"];
const DOCS = ["invoice-generator", "markdown-editor", "word-counter", "text-cleaner", "text-compare", "regex-tester"];
const EVERYDAY = ["scientific-calculator", "percentage-calculator", "date-calculator", "unit-converter", "password-generator", ...DEV_GROUPS.everyday];
const AUDIO = ["audio-studio", "audio-converter"];
const RECORDING = ["voice-recorder", "screen-recorder"];
const VIDEO = ["video-watermark-remover", "video-studio", "video-tools"];
const LEARN = ["learning-academy", "free-learning-resources", "techvisual", "code-playground"];

export const GROUPS: ToolGroup[] = [
  { id: "watermark", icon: Eraser, title: "group.watermark", blurb: "group.watermark.blurb", tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", match: ids("image-watermark-remover", "pdf-watermark-remover", "video-watermark-remover") },
  { id: "image", icon: Image, title: "group.image", blurb: "group.image.blurb", tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", match: ids(...IMAGE) },
  { id: "pdf", icon: FileType2, title: "group.pdf", blurb: "group.pdf.blurb", tone: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300", match: ids(...PDF) },
  { id: "documents", icon: FileText, title: "group.documents", blurb: "group.documents.blurb", tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", match: ids(...DOCS) },
  { id: "government", icon: Landmark, title: "group.government", blurb: "group.government.blurb", tone: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300", match: (t) => t.category === "government" },
  { id: "students", icon: GraduationCap, title: "group.students", blurb: "group.students.blurb", tone: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300", match: (t) => t.category === "students" },
  { id: "finance", icon: Wallet, title: "group.finance", blurb: "group.finance.blurb", tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300", match: (t) => t.category === "finance" },
  { id: "developer", icon: Braces, title: "group.developer", blurb: "group.developer.blurb", tone: "bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200", match: ids(...DEV_GROUPS.developer) },
  { id: "data", icon: Table2, title: "group.data", blurb: "group.data.blurb", tone: "bg-lime-100 text-lime-800 dark:bg-lime-950 dark:text-lime-300", match: ids(...DEV_GROUPS.data) },
  { id: "text", icon: Type, title: "group.text", blurb: "group.text.blurb", tone: "bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300", match: ids(...DEV_GROUPS.text) },
  { id: "security", icon: ShieldCheck, title: "group.security", blurb: "group.security.blurb", tone: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300", match: ids(...DEV_GROUPS.security, "password-generator") },
  { id: "everyday", icon: Calculator, title: "group.everyday", blurb: "group.everyday.blurb", tone: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300", match: ids(...EVERYDAY) },
  { id: "learn", icon: BookOpen, title: "group.learn", blurb: "group.learn.blurb", tone: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300", match: ids(...LEARN) },
  { id: "careers", icon: Briefcase, title: "group.careers", blurb: "group.careers.blurb", tone: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-300", match: (t) => t.category === "careers" },
  { id: "abroad", icon: Plane, title: "group.abroad", blurb: "group.abroad.blurb", tone: "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300", match: (t) => t.category === "move-abroad" },
  { id: "create", icon: Wrench, title: "group.create", blurb: "group.create.blurb", tone: "bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950 dark:text-fuchsia-300", match: (t) => t.category === "create" && !AUDIO.includes(t.id) && !RECORDING.includes(t.id) && !ids(...VIDEO)(t) },
  { id: "video", icon: Video, title: "group.video", blurb: "group.video.blurb", tone: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300", match: ids(...VIDEO) },
  { id: "audio", icon: AudioLines, title: "group.audio", blurb: "group.audio.blurb", tone: "bg-pink-100 text-pink-700 dark:bg-pink-950 dark:text-pink-300", match: ids(...AUDIO) },
  { id: "recording", icon: Mic, title: "group.recording", blurb: "group.recording.blurb", tone: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300", match: ids(...RECORDING) },
  { id: "ocr", icon: ScanText, title: "group.ocr", blurb: "group.ocr.blurb", tone: "bg-stone-200 text-stone-800 dark:bg-stone-800 dark:text-stone-200", match: ids("image-to-text", "pdf-ocr") },
  { id: "ai", icon: Sparkles, title: "group.ai", blurb: "group.ai.blurb", tone: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950 dark:text-yellow-300", match: (t) => t.category === "ai" },
];

export const groupById = (id: string | undefined) => GROUPS.find((g) => g.id === id && !g.soon);

/** The first live group a tool belongs to (for breadcrumbs). */
export const groupOf = (t: ToolEntry) => GROUPS.find((g) => !g.soon && g.match?.(t));
