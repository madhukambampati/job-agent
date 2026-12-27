/**
 * On-device text recognition with Tesseract (tesseract.js). Everything it runs comes from the
 * model store, already checked against its pinned SHA-256: the engine and worker are joined into
 * one script, imported by a dedicated same-origin worker with its own CSP. Language data
 * is read from the model store only (no CDN, no second download).
 */
import type { Worker as TessWorker } from "tesseract.js";
import { OCR_ENGINE, OCR_LANGS, type OcrLang } from "./models";
import { CACHE_NAME, fileUrl, filesFor, readFile, type Env } from "./manager";
import type { Capabilities } from "./capability";
import workerPath from "./ocr.worker.js?url&no-inline";

/** Placeholder address for language data; never contacted (see createOcr). */
const LANG_HOST = "https://models.invalid";

export interface OcrProgress {
  status: string;
  /** 0–1 for the current step. */
  progress: number;
}

export interface Reading {
  start: number;
  word: string;
  alternative: string;
  sample: ImageData;
}

export interface OcrResult {
  readings?: Reading[];
  text: string;
  /** Tesseract's mean word confidence, 0–100. */
  confidence: number;
}

interface ScanOptions { review?: boolean; pageDpi?: number }

export interface Ocr {
  recognize(image: HTMLCanvasElement, options?: ScanOptions): Promise<OcrResult>;
  /** Stops at once and frees the engine's memory. */
  terminate(): Promise<void>;
}

// A second reading is a suggestion only. Bind it to the exact word in the
// unedited text. Keep at most six small crops per image, in memory only.
export function reviewCandidates(text: string, tsv: string) {
  const words: { start: number; word: string; x: number; y: number; width: number; height: number }[] = [];
  let cursor = 0;
  for (const row of tsv.split("\n")) {
    const cells = row.split("\t");
    if (cells[0] !== "5") continue;
    const word = cells[11]?.trim();
    if (!word) continue;
    while (cursor < text.length && /\s/u.test(text[cursor]!)) cursor++;
    if (!text.startsWith(word, cursor)) break;
    const start = cursor;
    cursor += word.length;
    const x = Number(cells[6]), y = Number(cells[7]), width = Number(cells[8]), height = Number(cells[9]);
    if (Number(cells[10]) >= 90 || !/[\u0c00-\u0c7f]/u.test(word) || ![x,y,width,height].every(Number.isInteger)) continue;
    if (height < 12 || height > 160 || width < 8 || width > 480 || x < 0 || y < 0) continue;
    words.push({ start, word, x, y, width, height });
    if (words.length === 6) break;
  }
  return words;
}

// Tesseract 7 converts canvas/Blob inputs asynchronously, then posts the job even
// if terminate() has cleared its worker. Finish encoding here so a stopped scan
// never hands it a late job. Only our own rasterised PNG bytes cross this boundary.
async function recognizeCanvas(w: TessWorker, image: HTMLCanvasElement, signal: AbortSignal, tsv = false) {
  signal.throwIfAborted();
  const png = await new Promise<Blob>((resolve, reject) => {
    image.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not prepare this image for recognition.")), "image/png");
  });
  signal.throwIfAborted();
  const bytes = new Uint8Array(await png.arrayBuffer());
  signal.throwIfAborted();
  // The browser adapter accepts Uint8Array directly. The package types list
  // only its Node subtype Buffer for this binary input path.
  return w.recognize(bytes as Parameters<TessWorker["recognize"]>[0], {}, { text: true, tsv });
}

async function secondReadings(w: TessWorker, image: HTMLCanvasElement, text: string, tsv: string, signal: AbortSignal) {
  const results: Reading[] = [];
  for (const { start, word, x, y, width, height } of reviewCandidates(text, tsv)) {
    if (signal.aborted) break;
    const pad = Math.round(height / 4);
    const crop = document.createElement("canvas");
    // Keep vowel marks at their original resolution. Canvas downsampling
    // differs across platforms and can turn distinct glyphs into the same word.
    crop.width = width + 2 * pad;
    crop.height = height + 2 * pad;
    try {
      const ctx = crop.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.drawImage(image, pad - x, pad - y);
      const alternative = (await recognizeCanvas(w, crop, signal)).data.text.trim();
      if (alternative !== word && /^[\u0c00-\u0c7f]+$/u.test(alternative) && Math.abs(alternative.length - word.length) <= 2) {
        results.push({start, word, alternative, sample: ctx.getImageData(0, 0, crop.width, crop.height)});
      }
    } finally {
      crop.width = crop.height = 0;
    }
  }
  return results;
}

const STATUS: Record<string, string> = {
  "loading tesseract core": "Starting the engine",
  "initializing tesseract": "Starting the engine",
  "loading language traineddata": "Loading the language model",
  "initializing api": "Preparing",
  "recognizing text": "Recognising text",
};

export async function createOcr(env: Env, caps: Pick<Capabilities, "simd">, langs: OcrLang[], onProgress?: (p: OcrProgress) => void): Promise<Ocr> {
  if (!langs.length) throw new Error("Choose at least one language.");
  const [worker, core] = filesFor(OCR_ENGINE, caps);
  const [workerJs, coreJs] = await Promise.all([readFile(env, worker!), readFile(env, core!)]);
  // Check each language file before use (readFile verifies its SHA-256).
  for (const code of langs) await readFile(env, OCR_LANGS[code].files[0]!);
  // tesseract.js 7 can't take language data as bytes (its initialise step uses the bytes as the
  // language name), so it is given a placeholder address instead, and a short script placed
  // before the worker answers that address from the model store. No request leaves the page.
  const map: Record<string, string> = {};
  for (const code of langs) map[`${LANG_HOST}/${code}.traineddata.gz`] = new URL(fileUrl(env, OCR_LANGS[code].files[0]!), location.href).href;
  const shim = `(() => {
    const languages = ${JSON.stringify(map)};
    self.fetch = async url => {
      if (typeof url === "string" && Object.hasOwn(languages, url)) {
        const cache = await caches.open(${JSON.stringify(CACHE_NAME)});
        const hit = await cache.match(languages[url]);
        if (hit) return hit;
      }
      return new Response(null, { status: 404 });
    };
  })();\n`;
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  // The engine defines self.TesseractCore; the worker then uses it instead of fetching one.
  const url = URL.createObjectURL(new Blob([shim, coreJs as BlobPart, "\n;\n", workerJs as BlobPart], { type: "text/javascript" }));
  let w: TessWorker;
  try {
    w = await createWorker(langs, OEM.LSTM_ONLY, {
      workerPath,
      workerBlobURL: false,
      corePath: url,
      langPath: LANG_HOST,
      cacheMethod: "none",
      gzip: true,
      logger: (m: { status: string; progress: number }) => onProgress?.({ status: STATUS[m.status] ?? m.status, progress: m.progress }),
      errorHandler: () => {},
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  // terminate() stops Tesseract without settling pending recognition jobs.
  // Unblock both full scans and second readings so Stop always allows a retry.
  const controller = new AbortController();
  const { signal } = controller;
  async function scan(image: HTMLCanvasElement, { review = false, pageDpi }: ScanOptions) {
    // A scanned page may contain separate blocks at very different font sizes.
    // The default single-block mode can discard a title as an outlier.
    if (pageDpi !== undefined) {
      await w.setParameters({ tessedit_pageseg_mode: PSM.AUTO, user_defined_dpi: String(Math.max(70, Math.round(pageDpi))) });
    }
    const check = review && langs.length === 1 && langs[0] === "tel";
    const r = await recognizeCanvas(w, image, signal, check);
    const text = r.data.text.replace(/\n{3,}/g, "\n\n").trim();
    const confidence = Math.round(r.data.confidence ?? 0);
    if (!check || !r.data.tsv || signal.aborted) return { text, confidence };
    const readings = await secondReadings(w, image, text, r.data.tsv, signal).catch(() => []);
    return { text, confidence, readings };
  }
  return {
    async recognize(image, options = {}) {
      signal.throwIfAborted();
      let abort: () => void;
      const interrupted = new Promise<never>((_, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
      });
      try {
        return await Promise.race([scan(image, options), interrupted]);
      } finally {
        signal.removeEventListener("abort", abort!);
      }
    },
    async terminate() {
      if (signal.aborted) return;
      controller.abort();
      await w.terminate();
    },
  };
}
