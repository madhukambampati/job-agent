import { decodeImage, encode, ImageError, loadFile, type LoadedFile } from "@platform/image-tools/ui";
import { KINDS, looksComplete, padJpeg, searchQuality } from "@platform/image-tools/engine";
import type { FileFacts, Rect } from "../engine";
import type { GovText } from "../engine";
import { formatMessage } from "@platform/i18n";

export { ImageError, loadFile, type LoadedFile };

/** Draws `crop` of an image (upright, after EXIF rotation) into a new W×H canvas. */
export async function drawCrop(f: LoadedFile, crop: Rect, W: number, H: number, background = "#ffffff"): Promise<HTMLCanvasElement> {
  const d = await decodeImage(f);
  try {
    // Halve in steps first for large reductions, so the result isn't aliased.
    let src: CanvasImageSource = d.source, r = { ...crop };
    while (r.width / 2 > W && r.height / 2 > H) {
      const c = document.createElement("canvas");
      c.width = Math.round(r.width / 2);
      c.height = Math.round(r.height / 2);
      const x = c.getContext("2d")!;
      x.imageSmoothingQuality = "high";
      x.drawImage(src, r.x, r.y, r.width, r.height, 0, 0, c.width, c.height);
      src = c;
      r = { x: 0, y: 0, width: c.width, height: c.height };
    }
    const out = document.createElement("canvas");
    out.width = W;
    out.height = H;
    const ctx = out.getContext("2d")!;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, r.x, r.y, r.width, r.height, 0, 0, W, H);
    return out;
  } finally {
    d.close();
  }
}

/** The full upright image as a canvas no larger than `maxSide` (for previews and analysis). */
export async function previewCanvas(f: LoadedFile, maxSide = 900): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const d = await decodeImage(f);
  const { width, height } = d;
  d.close();
  const s = Math.min(1, maxSide / Math.max(width, height));
  return { canvas: await drawCrop(f, { x: 0, y: 0, width, height }, Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s))), width, height };
}

/**
 * Encodes a canvas as JPEG within byte limits: the best quality under the maximum, then padding up
 * to the minimum if needed (the picture doesn't change). Without limits, quality 0.92.
 */
export async function jpegWithin(c: HTMLCanvasElement, limits: { minBytes?: number; maxBytes?: number }, dpi = 300, tx: GovText = (source, vars) => formatMessage(source, "en", vars)): Promise<{ blob: Blob; quality: number; padded: number }> {
  let blob: Blob, quality = 0.92;
  if (limits.maxBytes !== undefined) {
    const blobs = new Map<number, Blob>();
    const { hit, sizeAtLowest } = await searchQuality(async (q) => {
      const b = await encode(c, "image/jpeg", { quality: q, dpi });
      blobs.set(q, b);
      return b.size;
    }, limits.maxBytes);
    if (!hit) throw new ImageError(tx("At these dimensions the smallest JPG is {actual} KB, over the {limit} KB limit.", { actual: Math.ceil(sizeAtLowest / 1000), limit: limits.maxBytes / 1000 }));
    blob = blobs.get(hit.quality)!;
    quality = hit.quality;
  } else blob = await encode(c, "image/jpeg", { quality, dpi });
  let padded = 0;
  if (limits.minBytes !== undefined && blob.size < limits.minBytes) {
    const p = padJpeg(new Uint8Array(await blob.arrayBuffer()), limits.minBytes);
    if (p && (limits.maxBytes === undefined || p.length <= limits.maxBytes)) {
      padded = p.length - blob.size;
      blob = new Blob([p as BlobPart], { type: "image/jpeg" });
    }
  }
  return { blob, quality, padded };
}

/** Reads what can be known about a file without uploading it: type, size, pixels, DPI, pages. */
export async function fileFacts(file: File | Blob, name = "file"): Promise<FileFacts> {
  const f = file instanceof File ? file : new File([file], name);
  const lf = await loadFile(f);
  let pages: number | null = null;
  if (lf.kind === "pdf") {
    try {
      const { openPdf } = await import("@platform/pdf-tools/engine");
      pages = (await openPdf(lf.bytes)).getPageCount();
    } catch {
      pages = null;
    }
  } else if (KINDS[lf.kind].image) {
    if (!lf.info || looksComplete(lf.bytes, lf.kind) === false) {
      throw new ImageError("This image is incomplete or damaged. Choose a complete copy.");
    }
    if (lf.kind === "tiff" && lf.info.frames !== 1) {
      // Multi-page TIFFs are inspected by directory, never decoded as just the first page.
      pages = lf.info.frames;
    } else {
      // Valid headers alone cannot prove that the image can be opened.
      const image = await decodeImage(lf);
      image.close();
      pages = 1;
    }
  }
  return {
    kind: lf.kind,
    bytes: lf.bytes.length,
    width: lf.info?.displayWidth ?? null,
    height: lf.info?.displayHeight ?? null,
    dpi: lf.info?.dpi ? lf.info.dpi.x : null,
    pages,
  };
}
