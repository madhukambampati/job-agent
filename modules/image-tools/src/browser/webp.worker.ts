/// <reference lib="webworker" />
// Only the baseline encoder is bundled. No user-supplied file goes into the
// module, just a bounded RGBA buffer. This worker has connect-src 'none'.
import init from "@jsquash/webp/codec/enc/webp_enc.js";
import { defaultOptions } from "@jsquash/webp/meta.js";

self.onmessage = async ({ data }: MessageEvent<{ image: ImageData; quality: number; wasmBinary: ArrayBuffer }>) => {
  const worker = self as DedicatedWorkerGlobalScope;
  try {
    const { image, quality, wasmBinary } = data;
    const options = { wasmBinary, noInitialRun: true };
    const encoder = await init(options);
    const encoded = encoder.encode(image.data, image.width, image.height, {
      ...defaultOptions, quality: Math.round(quality * 100), low_memory: 1,
    });
    if (!encoded) throw new Error("WebP encoding failed");
    worker.postMessage(encoded, [encoded.buffer]);
  } catch {
    worker.postMessage(null);
  }
};
