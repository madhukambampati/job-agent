/** Main-thread client for the HEIC worker. The worker (and the 1.4 MB decoder) loads only when a HEIC/HEIF file needs it. */
let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (v: ImageData) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./heic.worker.ts", import.meta.url), { type: "classic" });
  worker.onmessage = (e: MessageEvent<{ id: number; width?: number; height?: number; data?: Uint8ClampedArray<ArrayBuffer>; error?: string }>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    pending.delete(e.data.id);
    if (e.data.error || !e.data.data) p.reject(new Error(e.data.error ?? "HEIC decoding failed."));
    else p.resolve(new ImageData(e.data.data, e.data.width!, e.data.height!));
  };
  worker.onerror = (e) => {
    e.preventDefault();
    for (const p of pending.values()) p.reject(new Error("The HEIC decoder stopped unexpectedly. The image may be too large for this device."));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

export function decodeHeic(bytes: Uint8Array): Promise<ImageData> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const copy = bytes.slice();
    getWorker().postMessage({ id, bytes: copy }, [copy.buffer]);
  });
}
