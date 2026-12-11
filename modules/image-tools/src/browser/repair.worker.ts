import { repairRegion, type PixelRect } from "../engine/repair";
type Job = { id: number; pixels: Uint8ClampedArray; width: number; height: number; box: PixelRect };
const scope = self as unknown as { onmessage: ((event: MessageEvent<Job>) => void) | null; postMessage(value: unknown, transfer?: Transferable[]): void };
scope.onmessage = ({ data: job }) => {
  try {
    const pixels = repairRegion(job.pixels, job.width, job.height, job.box);
    scope.postMessage({ id: job.id, pixels }, [pixels.buffer as ArrayBuffer]);
  } catch (error) { scope.postMessage({ id: job.id, error: error instanceof Error ? error.message : "The selected area could not be replaced." }); }
};
