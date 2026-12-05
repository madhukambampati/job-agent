import { nextScale, padJpeg, searchQuality, type SizeLimits } from "../engine";
import { decodeImage, ImageError, type LoadedFile } from "./decode";
import { encode, render, type OutputFormat } from "./render";

export interface SizedResult {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
  /** Fraction of the original dimensions, 1 when not reduced. */
  scale: number;
  /** Bytes of padding added to reach the minimum (JPEG only). */
  padded: number;
}

const MIN_SIDE = 16;

/**
 * Encodes an image so its file size is at most `limits.maxBytes`: the highest quality that fits at
 * full size, and only if none fits, smaller dimensions. With a minimum, a JPEG that comes out too
 * small is padded with an ignored comment segment (the pixels don't change).
 */
export async function compressToSize(
  f: LoadedFile,
  limits: SizeLimits,
  o: { format: "image/jpeg" | "image/webp"; allowResize: boolean; pad: boolean; dpi?: number | null; signal?: { cancelled: boolean } },
): Promise<SizedResult> {
  const d = await decodeImage(f);
  try {
    let scale = 1;
    for (let attempt = 0; attempt < 12; attempt++) {
      const r = render(d, { resize: scale < 1 ? { mode: "percent", percent: scale * 100 } : undefined, background: o.format === "image/jpeg" ? "#ffffff" : null });
      const c = r.canvas;
      if (Math.min(c.width, c.height) < MIN_SIDE) break;
      const blobs = new Map<number, Blob>();
      const encodeAt = async (q: number) => {
        if (o.signal?.cancelled) throw new ImageError("Stopped.");
        const b = await encode(c, o.format as OutputFormat, { quality: q, dpi: o.dpi });
        blobs.set(q, b);
        return b.size;
      };
      const { hit, sizeAtLowest } = await searchQuality(encodeAt, limits.maxBytes);
      if (hit) {
        let blob = blobs.get(hit.quality)!;
        let padded = 0;
        if (limits.minBytes && blob.size < limits.minBytes && o.pad && o.format === "image/jpeg") {
          const p = padJpeg(new Uint8Array(await blob.arrayBuffer()), limits.minBytes);
          if (p && p.length <= limits.maxBytes) {
            padded = p.length - blob.size;
            blob = new Blob([p as BlobPart], { type: o.format });
          }
        }
        const out = { blob, width: c.width, height: c.height, quality: hit.quality, scale, padded };
        c.width = c.height = 0;
        return out;
      }
      c.width = c.height = 0;
      if (!o.allowResize) {
        throw new ImageError(`Even at the lowest quality this image is ${Math.ceil(sizeAtLowest / 1000)} KB at full size. Allow reducing the dimensions, or choose a larger limit.`);
      }
      scale = nextScale(scale, sizeAtLowest, limits.maxBytes);
    }
    throw new ImageError("This limit is too small for this image: it would have to shrink below 16 pixels.");
  } finally {
    d.close();
  }
}
