import { encodeBmp, planResize, rotatedSize, setDpi, transformMatrix, IDENTITY, type Rect, type ResizeMode, type Size, type Transform } from "../engine";
import { decodeImage, ImageError, type Decoded, type LoadedFile } from "./decode";
import { encodeWebp } from "./webp";

export type OutputFormat = "image/jpeg" | "image/png" | "image/webp" | "image/avif" | "image/bmp" | "image/tiff";

export const FORMAT_LABEL: Record<OutputFormat, string> = {
  "image/jpeg": "JPG",
  "image/png": "PNG",
  "image/webp": "WebP",
  "image/avif": "AVIF",
  "image/bmp": "BMP",
  "image/tiff": "TIFF",
};
/** Formats without transparency: transparent areas are filled with the background colour. */
export const NO_ALPHA: OutputFormat[] = ["image/jpeg", "image/bmp"];
/** Formats with a quality setting. */
export const LOSSY: OutputFormat[] = ["image/jpeg", "image/webp", "image/avif"];

function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function ctx2d(c: HTMLCanvasElement, willReadFrequently?: boolean): CanvasRenderingContext2D {
  const ctx = willReadFrequently ? c.getContext("2d", { willReadFrequently }) : c.getContext("2d");
  if (!ctx) throw new ImageError("This browser couldn't create a drawing surface. The image may be too large for this device.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

/** Downscales in halving steps first: a single large-factor drawImage aliases badly in most browsers. */
function stepDown(d: Decoded, src: Rect, target: Size): { source: CanvasImageSource; rect: Rect } {
  let source: CanvasImageSource = d.source, rect = src;
  if (d.vector) return { source, rect };
  while (rect.width / 2 >= target.width && rect.height / 2 >= target.height && rect.width > 2) {
    const w = Math.round(rect.width / 2), h = Math.round(rect.height / 2);
    const c = canvas(w, h);
    ctx2d(c).drawImage(source, rect.x, rect.y, rect.width, rect.height, 0, 0, w, h);
    source = c;
    rect = { x: 0, y: 0, width: w, height: h };
  }
  return { source, rect };
}

export interface RenderOptions {
  /** Prefer a readback-friendly backing store for the final canvas, where sampling is unchanged. */
  willReadFrequently?: boolean;
  /** Preserve source colours when sampling a palette; skips interpolated downscaling. */
  nearestNeighbour?: boolean;
  /** Region of the upright image to use. Defaults to all of it. */
  crop?: Rect;
  resize?: ResizeMode;
  /** Allow output larger than the source. Default false. */
  upscale?: boolean;
  transform?: Transform;
  /** Fill colour under transparent pixels (needed for JPG and BMP). */
  background?: string | null;
}

export interface Rendered {
  canvas: HTMLCanvasElement;
  limitedByNoUpscale: boolean;
  limitedByMaxSide: boolean;
}

export function render(d: Decoded, o: RenderOptions = {}): Rendered {
  const crop = o.crop ?? { x: 0, y: 0, width: d.width, height: d.height };
  const plan = o.resize
    ? planResize({ width: crop.width, height: crop.height }, o.resize, !o.upscale && !d.vector)
    : { output: { width: crop.width, height: crop.height }, source: { x: 0, y: 0, width: crop.width, height: crop.height }, limitedByNoUpscale: false, limitedByMaxSide: false };
  const src: Rect = { x: crop.x + plan.source.x, y: crop.y + plan.source.y, width: plan.source.width, height: plan.source.height };
  const t = o.transform ?? IDENTITY;
  const outSize = rotatedSize(plan.output, t.rotate);
  const c = canvas(outSize.width, outSize.height);
  const ctx = ctx2d(c, o.willReadFrequently);
  if (o.nearestNeighbour) ctx.imageSmoothingEnabled = false;
  if (o.background) {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  ctx.setTransform(...transformMatrix(plan.output, t));
  const stepped = o.nearestNeighbour ? { source: d.source, rect: src } : stepDown(d, src, plan.output);
  ctx.drawImage(stepped.source, stepped.rect.x, stepped.rect.y, stepped.rect.width, stepped.rect.height, 0, 0, plan.output.width, plan.output.height);
  return { canvas: c, limitedByNoUpscale: plan.limitedByNoUpscale, limitedByMaxSide: plan.limitedByMaxSide };
}

const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new ImageError("The browser couldn't encode the image. It may be too large for this device."))), type, quality));

let support: Promise<OutputFormat[]> | null = null;
let nativeWebp = false;
async function canvasSupports(c: HTMLCanvasElement, type: OutputFormat): Promise<boolean> {
  try {
    return (await toBlob(c, type, 0.8)).type === type;
  } catch {
    return false;
  }
}

/** WebP always has a local fallback. Only AVIF depends on native encoding. */
export function supportedOutputs(): Promise<OutputFormat[]> {
  support ??= (async () => {
    const c = canvas(2, 2);
    const out: OutputFormat[] = ["image/jpeg", "image/png", "image/webp"];
    nativeWebp = await canvasSupports(c, "image/webp");
    if (await canvasSupports(c, "image/avif")) out.push("image/avif");
    return [...out, "image/bmp", "image/tiff"];
  })();
  return support;
}

export interface EncodeOptions {
  /** 0–1, for JPG, WebP and AVIF. */
  quality?: number;
  /** Written into JPG, PNG, BMP and TIFF output. */
  dpi?: number | null;
}

export async function encode(c: HTMLCanvasElement, format: OutputFormat, o: EncodeOptions = {}): Promise<Blob> {
  if (format === "image/bmp" || format === "image/tiff") {
    const data = ctx2d(c).getImageData(0, 0, c.width, c.height).data;
    if (format === "image/bmp") return new Blob([encodeBmp(data, c.width, c.height, o.dpi ?? 96) as BlobPart], { type: format });
    const { default: UTIF } = await import("utif");
    let tif = new Uint8Array(UTIF.encodeImage(data.slice().buffer, c.width, c.height));
    if (o.dpi) tif = setDpiTiffSafe(tif, o.dpi);
    return new Blob([tif as BlobPart], { type: format });
  }
  const supported = await supportedOutputs();
  if (!supported.includes(format)) throw new ImageError(`This browser can't create ${FORMAT_LABEL[format]} files.`);
  if (format === "image/webp" && !nativeWebp) return encodeWebp(c, o.quality);
  const blob = await toBlob(c, format, LOSSY.includes(format) ? o.quality ?? 0.9 : undefined);
  // Browsers may substitute PNG for a requested type, even after a small probe passed.
  if (blob.type !== format) {
    if (format === "image/webp") return encodeWebp(c, o.quality);
    throw new ImageError(`This browser couldn't create the requested ${FORMAT_LABEL[format]} image.`);
  }
  if (o.dpi && (format === "image/jpeg" || format === "image/png")) {
    const withDpi = setDpi(new Uint8Array(await blob.arrayBuffer()), o.dpi);
    if (withDpi) return new Blob([withDpi as BlobPart], { type: format });
  }
  return blob;
}

/** UTIF writes no resolution tags, so setDpi has nothing to patch; leave the file as is in that case. */
function setDpiTiffSafe(b: Uint8Array, dpi: number): Uint8Array {
  return setDpi(b, dpi) ?? b;
}

export interface ProcessOptions extends RenderOptions, EncodeOptions {
  format: OutputFormat;
}

export interface Processed {
  blob: Blob;
  width: number;
  height: number;
  limitedByNoUpscale: boolean;
  limitedByMaxSide: boolean;
}

/** Decode → crop/resize/rotate → encode, releasing memory as it goes. */
export async function processImage(f: LoadedFile, o: ProcessOptions): Promise<Processed> {
  const d = await decodeImage(f);
  try {
    // Only formats without an alpha channel are flattened; PNG, WebP, AVIF and TIFF keep transparency.
    const r = render(d, { ...o, background: NO_ALPHA.includes(o.format) ? o.background ?? "#ffffff" : null });
    const blob = await encode(r.canvas, o.format, o);
    const out = { blob, width: r.canvas.width, height: r.canvas.height, limitedByNoUpscale: r.limitedByNoUpscale, limitedByMaxSide: r.limitedByMaxSide };
    r.canvas.width = r.canvas.height = 0;
    return out;
  } finally {
    d.close();
  }
}
