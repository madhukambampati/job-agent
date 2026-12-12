/** Browser-only helpers shared by the studios: decoding files, canvases and encoding. */
import { decodeImage, loadFile, ImageError } from "@platform/image-tools/ui";
import { blank, checkSize, fitSize, type Pixels } from "./photo/engine";
import { readImageInfo } from "@platform/image-tools/engine";
import { StudioError } from "./errors";

export { ImageError };

/** Largest side kept when an image is brought into a studio. */
export const IMPORT_MAX_SIDE = 4096;

export interface Imported {
  name: string;
  /** PNG or JPEG data URL (always a raster the studios can embed). */
  dataUrl: string;
  width: number;
  height: number;
  /** True when the image was made smaller to fit IMPORT_MAX_SIDE. */
  reduced: boolean;
  /** Original animation is not retained by the still-image editor import. */
  animated?: boolean;
}

export function canvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const x = c.getContext("2d", { willReadFrequently: true });
  if (!x) throw new ImageError("This browser couldn't create a drawing surface.");
  return x;
}

/** Reads any image file the site supports (JPG, PNG, WebP, AVIF, HEIC, TIFF, BMP, GIF, SVG). */
export async function importImage(file: File, maxSide = IMPORT_MAX_SIDE): Promise<Imported & { pixels: Pixels }> {
  const loaded = await loadFile(file);
  const dec = await decodeImage(loaded);
  try {
    const { width, height } = fitSize(dec.width, dec.height, maxSide, maxSide);
    checkSize(width, height);
    const c = canvas(width, height);
    const x = ctx2d(c);
    x.imageSmoothingQuality = "high";
    x.drawImage(dec.source, 0, 0, width, height);
    const data = x.getImageData(0, 0, width, height);
    const pixels: Pixels = { width, height, data: data.data };
    const opaque = isOpaque(pixels);
    return { name: file.name, dataUrl: c.toDataURL(opaque ? "image/jpeg" : "image/png", 0.92), width, height, reduced: width !== dec.width || height !== dec.height, animated: loaded.info?.animated ?? false, pixels };
  } finally {
    dec.close();
  }
}

export function isOpaque(p: Pixels): boolean {
  for (let i = 3; i < p.data.length; i += 4) if (p.data[i] < 255) return false;
  return true;
}

export function loadImageEl(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ImageError("An image couldn't be drawn."));
    img.src = src;
  });
}

export async function pixelsFromDataUrl(src: string): Promise<Pixels> {
  const img = await loadImageEl(src);
  const c = canvas(img.naturalWidth, img.naturalHeight);
  const x = ctx2d(c);
  x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height);
  return { width: c.width, height: c.height, data: d.data };
}

export function toImageData(p: Pixels): ImageData {
  return new ImageData(new Uint8ClampedArray(p.data), p.width, p.height);
}

export function pixelsToCanvas(p: Pixels): HTMLCanvasElement {
  const c = canvas(p.width, p.height);
  ctx2d(c).putImageData(toImageData(p), 0, 0);
  return c;
}

export function canvasToPixels(c: HTMLCanvasElement): Pixels {
  const d = ctx2d(c).getImageData(0, 0, c.width, c.height);
  return { width: c.width, height: c.height, data: d.data };
}

export type ExportFormat = "png" | "jpeg" | "webp";

export function canvasBlob(c: HTMLCanvasElement, format: ExportFormat, quality = 0.92): Promise<Blob> {
  const mime = `image/${format}`, width = c.width, height = c.height;
  return new Promise<Blob>((resolve, reject) => {
    c.toBlob(b => b?.size && b.type === mime ? resolve(b) : reject(new StudioError("This browser can't save {format} files. Choose PNG and try again.", { format: format.toUpperCase() })), mime, quality);
  }).then(async b => {
    const info = readImageInfo(new Uint8Array(await b.arrayBuffer()));
    if (!info || info.kind !== format || info.width !== width || info.height !== height) throw new StudioError("Saved image verification failed. Keep the original and try PNG or a smaller image.");
    return b;
  });
}

/** Flattens transparent pixels onto a colour (JPEG has no transparency). */
export function flatten(c: HTMLCanvasElement, colour: string): HTMLCanvasElement {
  const out = canvas(c.width, c.height);
  const x = ctx2d(out);
  x.fillStyle = colour;
  x.fillRect(0, 0, out.width, out.height);
  x.drawImage(c, 0, 0);
  return out;
}

let measurer: CanvasRenderingContext2D | null = null;
/** Measures text with the browser's fonts, for wrapping that matches what is drawn. */
export function measureText(font: string, s: string): number {
  measurer ??= ctx2d(canvas(1, 1));
  measurer.font = font;
  return measurer.measureText(s).width;
}

export function emptyPixels(w: number, h: number): Pixels {
  return blank(w, h);
}

export function baseName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}._ -]+/gu, "").trim() || "image";
}
