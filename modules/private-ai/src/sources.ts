/**
 * Where each model file served under /models/ comes from: an npm package pinned in package.json
 * (never a CDN). Versions are in the served names, so a cached copy is never stale. Compressed
 * language data is served as ".traineddata-gz", not ".gz": hosts send .gz files with
 * Content-Encoding: gzip, the browser unpacks them, and the bytes would no longer match their SHA-256.
 */
export interface Source {
  /** Path under /models/. */
  path: string;
  pkg: string;
  /** File inside the package. */
  file: string;
}

export const SOURCES: Source[] = [
  { path: "ocr/tesseract-worker-7.0.0.min.js", pkg: "tesseract.js", file: "dist/worker.min.js" },
  { path: "ocr/tesseract-core-simd-lstm-7.0.0.wasm.js", pkg: "tesseract.js-core", file: "tesseract-core-simd-lstm.wasm.js" },
  { path: "ocr/tesseract-core-lstm-7.0.0.wasm.js", pkg: "tesseract.js-core", file: "tesseract-core-lstm.wasm.js" },
  { path: "ocr/eng-4.0.0-best-int.traineddata-gz", pkg: "@tesseract.js-data/eng", file: "4.0.0_best_int/eng.traineddata.gz" },
  { path: "ocr/hin-4.0.0-best-int.traineddata-gz", pkg: "@tesseract.js-data/hin", file: "4.0.0_best_int/hin.traineddata.gz" },
  { path: "ocr/tel-4.0.0-best-int.traineddata-gz", pkg: "@tesseract.js-data/tel", file: "4.0.0_best_int/tel.traineddata.gz" },
];
