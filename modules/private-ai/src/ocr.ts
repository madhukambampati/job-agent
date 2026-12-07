/**
 * On-device text recognition with Tesseract (tesseract.js). Everything it runs comes from the
 * model store, already checked against its pinned SHA-256: the engine and worker are joined into
 * one script and started from a blob URL, and the language data is read from the model store, so
 * tesseract.js never fetches anything from the network (no CDN, no second download).
 */
import type { Worker as TessWorker } from "tesseract.js";
import { OCR_ENGINE, OCR_LANGS, type OcrLang } from "./models";
import { CACHE_NAME, fileUrl, filesFor, readFile, type Env } from "./manager";
import type { Capabilities } from "./capability";

/** Placeholder address for language data; never contacted (see createOcr). */
const LANG_HOST = "https://models.invalid";

export interface OcrProgress {
  status: string;
  /** 0–1 for the current step. */
  progress: number;
}

export interface OcrResult {
  text: string;
  /** Tesseract's mean word confidence, 0–100. */
  confidence: number;
}

export interface Ocr {
  recognize(image: HTMLCanvasElement): Promise<OcrResult>;
  /** Stops at once and frees the engine's memory. */
  terminate(): Promise<void>;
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
  const shim = `(()=>{const f=self.fetch.bind(self),M=${JSON.stringify(map)};self.fetch=(u,o)=>{const k=typeof u==="string"?M[u]:void 0;return k?caches.open(${JSON.stringify(CACHE_NAME)}).then(c=>c.match(k)).then(r=>r||new Response(null,{status:404})):f(u,o)};})();\n`;
  // The engine defines self.TesseractCore; the worker then uses it instead of fetching one.
  const url = URL.createObjectURL(new Blob([shim, coreJs as BlobPart, "\n;\n", workerJs as BlobPart], { type: "text/javascript" }));
  const { createWorker, OEM } = await import("tesseract.js");
  let w: TessWorker;
  try {
    w = await createWorker(langs, OEM.LSTM_ONLY, {
      workerPath: url,
      workerBlobURL: false,
      corePath: "unused.js",
      langPath: LANG_HOST,
      cacheMethod: "none",
      gzip: true,
      logger: (m: { status: string; progress: number }) => onProgress?.({ status: STATUS[m.status] ?? m.status, progress: m.progress }),
      errorHandler: () => {},
    });
  } finally {
    URL.revokeObjectURL(url);
  }
  return {
    async recognize(image) {
      const r = await w.recognize(image);
      return { text: r.data.text.replace(/\n{3,}/g, "\n\n").trim(), confidence: Math.round(r.data.confidence ?? 0) };
    },
    async terminate() {
      await w.terminate();
    },
  };
}
