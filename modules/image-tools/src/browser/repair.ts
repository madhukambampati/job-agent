import { pixelRect, validateRepair, type PatchPoint, type PercentRect, type PixelRect, type RepairMethod } from "../engine/repair";

type Drawing = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const cancelled = () => new DOMException("Cancelled", "AbortError");

/** One small worker per active tool; no file, model, storage or network access. */
export class RepairClient {
  private worker: Worker | null = null;
  private id = 0;
  private pending = new Map<number, { resolve(pixels: Uint8ClampedArray): void; reject(error: Error): void; cleanup(): void }>();

  dispose(reason: Error = cancelled()) {
    this.worker?.terminate(); this.worker = null;
    for (const job of this.pending.values()) { job.cleanup(); job.reject(reason); }
    this.pending.clear();
  }

  private run(pixels: Uint8ClampedArray, width: number, height: number, box: PixelRect, signal?: AbortSignal): Promise<Uint8ClampedArray> {
    if (signal?.aborted) return Promise.reject(cancelled());
    if (!this.worker) {
      if (typeof Worker === "undefined") return Promise.reject(new Error("This tool needs a browser with Web Workers."));
      this.worker = new Worker(new URL("./repair.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = ({ data }: MessageEvent<{ id: number; pixels?: Uint8ClampedArray; error?: string }>) => {
        const job = this.pending.get(data.id); if (!job) return;
        this.pending.delete(data.id); job.cleanup();
        if (data.error || !data.pixels) job.reject(new Error(data.error ?? "The selected area could not be replaced.")); else job.resolve(data.pixels);
      };
      this.worker.onerror = () => { this.dispose(new Error("The repair worker stopped. Try a smaller area or reload this tool.")); };
    }
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const abort = () => this.dispose();
      const cleanup = () => signal?.removeEventListener("abort", abort);
      this.pending.set(id, { resolve, reject, cleanup });
      signal?.addEventListener("abort", abort, { once: true });
      const owned = new Uint8ClampedArray(pixels);
      try { this.worker!.postMessage({ id, pixels: owned, width, height, box }, [owned.buffer]); }
      catch (error) { this.pending.delete(id); cleanup(); reject(error); }
    });
  }

  async paint(context: Drawing, width: number, height: number, area: PercentRect, method: RepairMethod, donor: PatchPoint, signal?: AbortSignal) {
    if (signal?.aborted) throw cancelled();
    const box = pixelRect(area, width, height);
    const source = method === "patch" ? { x: Math.floor(donor.x * width / 100), y: Math.floor(donor.y * height / 100) } : undefined;
    validateRepair(width, height, box, source);
    if (source) { context.putImageData(context.getImageData(source.x, source.y, box.width, box.height), box.x, box.y); return; }
    // Transfer only the selected area and its one-pixel boundary, not a whole video frame/page.
    const x = Math.max(0, box.x - 1), y = Math.max(0, box.y - 1);
    const w = Math.min(width, box.x + box.width + 1) - x, h = Math.min(height, box.y + box.height + 1) - y;
    const input = context.getImageData(x, y, w, h);
    const result = await this.run(input.data, w, h, { ...box, x: box.x - x, y: box.y - y }, signal);
    if (signal?.aborted) throw cancelled();
    context.putImageData(new ImageData(new Uint8ClampedArray(result), w, h), x, y);
  }
}
