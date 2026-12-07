/**
 * The models the Private AI tools can download. Each pack names its files, their pinned size and
 * SHA-256 (src/manifest.ts), its licence and where it comes from, so the page can say exactly
 * what will be downloaded before asking.
 */
import { MANIFEST } from "./manifest";

export interface ModelFile {
  path: string;
  bytes: number;
  sha256: string;
  /** Engine builds: a device downloads only the one it can run. */
  variant?: "simd" | "no-simd";
}

export interface ModelPack {
  id: string;
  name: string;
  /** What it is for, in one sentence. */
  purpose: string;
  licence: string;
  source: string;
  files: ModelFile[];
}

const file = (path: string, variant?: ModelFile["variant"]): ModelFile => {
  const m = MANIFEST[path];
  if (!m) throw new Error(`No manifest entry for ${path}: run the manifest script.`);
  return { path, ...m, ...(variant ? { variant } : {}) };
};

export const OCR_ENGINE: ModelPack = {
  id: "ocr-engine",
  name: "Text recognition engine (Tesseract)",
  purpose: "Reads text from pictures. Needed once by every language below.",
  licence: "Apache-2.0 (Tesseract, tesseract.js and tesseract.js-core)",
  source: "tesseract.js 7.0.0 and tesseract.js-core 7.0.0 from npm, served by this site",
  files: [
    file("ocr/tesseract-worker-7.0.0.min.js"),
    file("ocr/tesseract-core-simd-lstm-7.0.0.wasm.js", "simd"),
    file("ocr/tesseract-core-lstm-7.0.0.wasm.js", "no-simd"),
  ],
};

export type OcrLang = "eng" | "hin" | "tel";

export const OCR_LANGS: Record<OcrLang, ModelPack & { label: string }> = {
  eng: {
    id: "ocr-eng", label: "English", name: "English text model", purpose: "Recognises English and other Latin-script text.",
    licence: "Apache-2.0 (tessdata_best, integer version)", source: "@tesseract.js-data/eng 1.0.0 from npm, served by this site",
    files: [file("ocr/eng-4.0.0-best-int.traineddata-gz")],
  },
  hin: {
    id: "ocr-hin", label: "Hindi", name: "Hindi text model", purpose: "Recognises Hindi (Devanagari) text.",
    licence: "Apache-2.0 (tessdata_best, integer version)", source: "@tesseract.js-data/hin 1.0.0 from npm, served by this site",
    files: [file("ocr/hin-4.0.0-best-int.traineddata-gz")],
  },
  tel: {
    id: "ocr-tel", label: "Telugu", name: "Telugu text model", purpose: "Recognises Telugu text.",
    licence: "Apache-2.0 (tessdata_best, integer version)", source: "@tesseract.js-data/tel 1.0.0 from npm, served by this site",
    files: [file("ocr/tel-4.0.0-best-int.traineddata-gz")],
  },
};

export const PACKS: ModelPack[] = [OCR_ENGINE, ...Object.values(OCR_LANGS)];
