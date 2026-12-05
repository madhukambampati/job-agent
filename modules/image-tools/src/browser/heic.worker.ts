/// <reference lib="webworker" />
// Decodes HEIC/HEIF with libheif (LGPL-3.0, loaded unmodified as a separate file). Runs in a worker so
// a large photo doesn't freeze the page. Input bytes never leave this browser.
// The Emscripten glue is loaded as its own unmodified file with importScripts (a classic worker), so the
// LGPL library stays a separate, replaceable file and the bundler never rewrites it.
import glueUrl from "libheif-js/libheif-wasm/libheif.js?url";
import wasmUrl from "libheif-js/libheif-wasm/libheif.wasm?url";

declare const libheif: (o: object) => LibHeif;

interface HeifImage {
  get_width(): number;
  get_height(): number;
  display(target: { data: Uint8ClampedArray; width: number; height: number }, cb: (r: unknown) => void): void;
  free?(): void;
}
interface LibHeif {
  HeifDecoder: new () => { decode(b: Uint8Array): HeifImage[] };
}

let ready: Promise<LibHeif> | null = null;
function load(): Promise<LibHeif> {
  ready ??= fetch(wasmUrl)
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load the HEIC decoder (${r.status}).`);
      return r.arrayBuffer();
    })
    .then(
      (wasmBinary) =>
        new Promise<LibHeif>((resolve) => {
          importScripts(glueUrl);
          // Emscripten fills in and returns this same object. With wasmBinary supplied it may finish
          // initialising synchronously, before libheif() returns, so resolve with the object itself.
          const mod: Record<string, unknown> = {
            wasmBinary,
            onRuntimeInitialized: () => resolve(mod as unknown as LibHeif),
            print: () => {},
            printErr: () => {},
          };
          libheif(mod);
        }),
    );
  return ready;
}

self.onmessage = async (e: MessageEvent<{ id: number; bytes: Uint8Array }>) => {
  const { id, bytes } = e.data;
  try {
    const lib = await load();
    const images = new lib.HeifDecoder().decode(bytes);
    if (!images.length) throw new Error("No image found in this HEIC/HEIF file.");
    // The primary image is the largest top-level image (others are previews or depth maps).
    const img = images.reduce((a, b) => (b.get_width() * b.get_height() > a.get_width() * a.get_height() ? b : a));
    const width = img.get_width(), height = img.get_height();
    const data = new Uint8ClampedArray(width * height * 4);
    const out = await new Promise<unknown>((resolve) => img.display({ data, width, height }, resolve));
    for (const i of images) i.free?.();
    if (!out) throw new Error("This HEIC/HEIF image could not be decoded.");
    (self as DedicatedWorkerGlobalScope).postMessage({ id, width, height, data }, [data.buffer]);
  } catch (err) {
    (self as DedicatedWorkerGlobalScope).postMessage({ id, error: err instanceof Error ? err.message : String(err) });
  }
};
