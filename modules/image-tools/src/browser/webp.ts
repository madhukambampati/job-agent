import wasmUrl from "@jsquash/webp/codec/enc/webp_enc.wasm?url";
import { readImageInfo } from "../engine";
import { ImageError } from "./decode";

/** Fallback for WebKit. One worker per encode frees WebAssembly memory after a large photo. */
export async function encodeWebp(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  const { width, height } = canvas;
  if (width > 16383 || height > 16383 || width * height > 25_000_000) {
    throw new ImageError("For WebP in this browser, resize to 25 megapixels or less with each side under 16,384 pixels.");
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ImageError("The image is too large for this device.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  let worker: Worker | undefined;
  try {
    const response = await fetch(wasmUrl, { signal: controller.signal, credentials: "omit" });
    if (!response.ok) throw new Error("Missing encoder");
    const wasmBinary = await response.arrayBuffer();
    const image = ctx.getImageData(0, 0, width, height);
    const encoder = worker = new Worker(new URL("./webp.worker.ts", import.meta.url), { type: "module" });
    const bytes = await new Promise<Uint8Array<ArrayBuffer> | null>((resolve, reject) => {
      encoder.onmessage = event => resolve(event.data);
      encoder.onerror = encoder.onmessageerror = () => reject(new Error("WebP worker stopped"));
      controller.signal.onabort = () => reject(new Error("WebP conversion timed out"));
      encoder.postMessage({ image, quality, wasmBinary }, [image.data.buffer, wasmBinary]);
    });
    const info = bytes && readImageInfo(bytes);
    if (!bytes || info?.kind !== "webp" || info.width !== width || info.height !== height) throw new Error("Invalid WebP");
    return new Blob([bytes], { type: "image/webp" });
  } catch {
    throw new ImageError("This browser needs the local WebP encoder. Try a smaller image, or reconnect to load the encoder and try again.");
  } finally {
    clearTimeout(timer);
    worker?.terminate();
  }
}
