import { MAX_PIXELS, MAX_SIDE, readImageInfo, sniff, type FileKind, type ImageInfo } from "../engine";
import { decodeHeic } from "./heic";

/** A user-facing failure with a plain-language message. */
export class ImageError extends Error {}

/** Per-file limit; larger files are refused before reading pixels. */
export const MAX_FILE_BYTES = 200 * 1024 * 1024;

export interface LoadedFile {
  file: File;
  bytes: Uint8Array;
  kind: FileKind;
  info: ImageInfo | null;
}

export async function loadFile(file: File): Promise<LoadedFile> {
  if (file.size > MAX_FILE_BYTES) throw new ImageError(`${file.name} is larger than 200 MB, the most these tools accept.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniff(bytes).kind;
  return { file, bytes, kind, info: readImageInfo(bytes) };
}

/** Anything that can be drawn onto a canvas, plus its upright size. */
export interface Decoded {
  width: number;
  height: number;
  source: CanvasImageSource;
  /** True for vector sources: drawing at a larger size stays sharp. */
  vector: boolean;
  close(): void;
}

const DECODABLE: FileKind[] = ["jpeg", "png", "gif", "webp", "avif", "heic", "heif", "bmp", "tiff", "svg", "ico"];

export function checkDecodable(f: LoadedFile): void {
  if (!DECODABLE.includes(f.kind)) throw new ImageError(`${f.file.name} is not an image these tools can read${f.kind !== "unknown" && f.kind !== "text" ? ` (it is a ${f.kind.toUpperCase()} file)` : ""}.`);
  const i = f.info;
  if (!i) throw new ImageError(`${f.file.name} looks like a ${f.kind.toUpperCase()} image but its header is damaged.`);
  if (f.kind === "tiff" && i.frames !== 1) {
    if (i.frames === null) throw new ImageError("The TIFF page count could not be verified. Try an intact single-page TIFF.");
    throw new ImageError(`This TIFF has ${i.frames} pages. Save each page as a separate image before converting it.`);
  }
  if (i.width * i.height > MAX_PIXELS) throw new ImageError(`${f.file.name} is ${i.width.toLocaleString()} × ${i.height.toLocaleString()} pixels, over the 100-megapixel limit. Images that large can crash the browser tab.`);
  if (f.kind !== "svg" && (i.width > MAX_SIDE * 4 || i.height > MAX_SIDE * 4)) throw new ImageError(`${f.file.name} has a side longer than ${(MAX_SIDE * 4).toLocaleString()} pixels.`);
}

async function fromBitmap(blob: Blob): Promise<Decoded> {
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  return { width: bmp.width, height: bmp.height, source: bmp, vector: false, close: () => bmp.close() };
}

async function fromImageData(d: ImageData): Promise<Decoded> {
  const bmp = await createImageBitmap(d);
  return { width: bmp.width, height: bmp.height, source: bmp, vector: false, close: () => bmp.close() };
}

async function decodeTiff(bytes: Uint8Array): Promise<ImageData> {
  const { default: UTIF } = await import("utif");
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const ifds = UTIF.decode(buf);
  const page = ifds.find((p) => p.width && p.height) ?? ifds[0];
  if (!page) throw new ImageError("No image found in this TIFF file.");
  UTIF.decodeImage(buf, page);
  const rgba = UTIF.toRGBA8(page);
  if (!page.width || !page.height || rgba.length < page.width * page.height * 4) throw new ImageError("This TIFF uses a compression these tools can't read.");
  return new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, page.width * page.height * 4), page.width, page.height);
}

async function decodeSvg(bytes: Uint8Array, info: ImageInfo): Promise<Decoded> {
  // Drawn through <img>: browsers never run scripts or fetch external resources for SVG images.
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/svg+xml" }));
  const img = new Image();
  img.decoding = "async";
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new ImageError("This SVG could not be drawn. It may be malformed.");
  }
  const width = info.width || img.naturalWidth || 1024, height = info.height || img.naturalHeight || 1024;
  return { width, height, source: img, vector: true, close: () => URL.revokeObjectURL(url) };
}

/** Decodes any supported image to something drawable, applying EXIF orientation. */
export async function decodeImage(f: LoadedFile): Promise<Decoded> {
  checkDecodable(f);
  const blob = new Blob([f.bytes as BlobPart], { type: `image/${f.kind}` });
  try {
    switch (f.kind) {
      case "svg":
        return await decodeSvg(f.bytes, f.info!);
      case "tiff":
        return await fromImageData(await decodeTiff(f.bytes));
      case "heic":
      case "heif":
        try {
          return await fromBitmap(blob); // Safari decodes HEIC natively
        } catch {
          return await fromImageData(await decodeHeic(f.bytes));
        }
      default:
        return await fromBitmap(blob);
    }
  } catch (e) {
    if (e instanceof ImageError) throw e;
    if (f.kind === "avif") throw new ImageError(`This browser can't decode AVIF images. Try a current version of Chrome, Edge, Firefox or Safari.`);
    throw new ImageError(`${f.file.name} could not be decoded${e instanceof Error && e.message ? `: ${e.message}` : "."}`);
  }
}
