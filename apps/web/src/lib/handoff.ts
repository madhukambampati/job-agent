import { configureHandoff, type HandoffTarget } from "@platform/core";
import { registry } from "./site";

/**
 * Tools that can receive files from another tool (D-110). Each one's page picks the files up
 * through its file picker (or, for text tools, its input box). Only routes in the registry are kept.
 */
const IMAGE = ["image/*"], PDF = ["application/pdf"], TEXT = ["text/plain"];
const LIST: [id: string, accepts: string[], multiple: boolean][] = [
  ["image-watermark-remover", IMAGE, false],
  ["pdf-watermark-remover", PDF, false],
  ["video-watermark-remover", ["video/*"], false],
  ["images-to-pdf", IMAGE, true],
  ["image-compressor", IMAGE, true],
  ["compress-image-to-size", IMAGE, true],
  ["image-resizer", IMAGE, true],
  ["image-converter", IMAGE, true],
  ["image-cropper", IMAGE, false],
  ["rotate-flip-image", IMAGE, true],
  ["image-metadata", IMAGE, true],
  ["image-dimensions-dpi", IMAGE, true],
  ["image-to-text", IMAGE, true],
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
    return t ? [{ route: t.route, name: t.name, accepts, multiple }] : [];
  });
}

export function setupHandoff(navigate: (route: string) => void, current: () => string): void {
  configureHandoff({ targets: handoffTargets(), navigate, current });
}
