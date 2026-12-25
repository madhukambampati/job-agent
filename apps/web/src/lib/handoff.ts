import { scanLimits, scanTypes } from "@platform/pdf-tools";
import { configureHandoff, type HandoffTarget } from "@platform/core";
import { registry } from "./site";

/**
 * Tools that can receive files from another tool (D-110). Each one's page picks the files up
 * through its file picker (or, for text tools, its input box). Only routes in the registry are kept.
 */
const IMAGE = ["image/*"], PDF = ["application/pdf"], TEXT = ["text/plain"];
const LIST: [id: string, accepts: string[], multiple: boolean][] = [
  ["file-inspector", ["image/*", "application/*", "text/*", "video/*", "audio/*"], true],
  ["batch-file-renamer", ["image/*", "application/*", "text/*", "video/*", "audio/*"], true],
  ["compare-pdf", PDF, true],
  ["sign-pdf", PDF, false],
  ["scan-document", scanTypes, true],
  ["images-to-pdf", IMAGE, true],
  ["image-compressor", IMAGE, true],
  ["compress-image-to-size", IMAGE, true],
  ["image-resizer", IMAGE, true],
  ["image-converter", IMAGE, true],
  ["image-cropper", IMAGE, false],
  ["rotate-flip-image", IMAGE, true],
  ["photo-studio", IMAGE, false],
  ["design-studio", IMAGE, false],
  ["collage-maker", IMAGE, true],
  ["passport-photo", IMAGE, false],
  ["image-metadata", IMAGE, true],
  ["image-dimensions-dpi", IMAGE, true],
  ["image-to-text", IMAGE, true],
  ["video-tools", ["video/*"], false],
  ["trim-video", ["video/*"], false],
  ["compress-video", ["video/*"], false],
  ["merge-videos", ["video/*"], true],
  ["crop-video", ["video/*"], false],
  ["rotate-video", ["video/*"], false],
  ["mute-video", ["video/*"], false],
  ["mov-to-mp4", ["video/quicktime"], false],
  ["mp4-to-webm", ["video/mp4"], false],
  ["webm-to-mp4", ["video/webm"], false],
  ["extract-audio-from-video", ["video/*"], false],
  ["video-studio", ["video/*", "audio/*", "image/*"], true],
  ["audio-converter", ["audio/*"], true],
  ["mp3-converter", ["audio/*"], true],
  ["epub-to-pdf", ["application/epub+zip"], true],
  ["excel-to-pdf", ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], true],
  ["powerpoint-to-pdf", ["application/vnd.openxmlformats-officedocument.presentationml.presentation"], true],
  ["fill-pdf-form", PDF, false],
  ["annotate-pdf", PDF, false],
  ["word-to-pdf", ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"], true],
  ["excel-converter", ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], false],
  ["audio-studio", ["audio/*"], true],
  ["grayscale-image", IMAGE, true],
  ["add-border-to-image", IMAGE, true],
  ["merge-pdf", PDF, true],
  ["compress-pdf", PDF, false],
  ["split-pdf", PDF, false],
  ["organize-pdf", PDF, false],
  ["protect-pdf", PDF, false],
  ["watermark-pdf", PDF, false],
  ["pdf-page-numbers", PDF, false],
  ["redact-pdf", PDF, false],
  ["pdf-metadata", PDF, false],
  ["pdf-to-images", PDF, false],
  ["pdf-to-text", PDF, false],
  ["pdf-ocr", PDF, false],
  ["pdf-viewer", PDF, false],
  ["txt-to-pdf", TEXT, false],
  ["json-formatter", TEXT, false],
  ["json-to-csv", TEXT, false],
  ["csv-to-json", TEXT, false],
  ["word-frequency", TEXT, false],
  ["case-converter", TEXT, false],
  ["find-and-replace", TEXT, false],
  ["remove-line-breaks", TEXT, false],
  ["readability-checker", TEXT, false],
];

export function handoffTargets(): HandoffTarget[] {
  const byId = new Map(registry.filter((t) => t.status === "available").map((t) => [t.id, t]));
  return LIST.flatMap(([id, accepts, multiple]) => {
    const t = byId.get(id);
    return t ? [{ route: t.route, name: t.name, accepts, multiple, ...(id === "scan-document" ? scanLimits : {}) }] : [];
  });
}

export function setupHandoff(navigate: (route: string) => void, current: () => string): void {
  configureHandoff({ targets: handoffTargets(), navigate, current });
}
