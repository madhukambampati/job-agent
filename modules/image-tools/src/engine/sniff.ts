import { ascii, startsWith, u32be } from "./bytes";

/**
 * Identifies a file by its content (magic bytes), never by its name. Used to refuse files that
 * aren't what their extension claims, and to choose a decoder.
 */
export type FileKind =
  | "jpeg" | "png" | "gif" | "webp" | "avif" | "heic" | "heif" | "bmp" | "tiff" | "svg" | "ico"
  | "pdf" | "zip" | "gzip" | "7z" | "rar" | "mp4" | "mov" | "webm" | "mp3" | "wav" | "ogg" | "flac"
  | "text" | "unknown";

export interface KindInfo {
  kind: FileKind;
  mime: string;
  label: string;
  /** Usual file extensions, most common first. */
  extensions: string[];
  image: boolean;
}

const K = (kind: FileKind, mime: string, label: string, extensions: string[], image = false): KindInfo => ({ kind, mime, label, extensions, image });

export const KINDS: Record<FileKind, KindInfo> = {
  jpeg: K("jpeg", "image/jpeg", "JPEG image", ["jpg", "jpeg", "jfif"], true),
  png: K("png", "image/png", "PNG image", ["png"], true),
  gif: K("gif", "image/gif", "GIF image", ["gif"], true),
  webp: K("webp", "image/webp", "WebP image", ["webp"], true),
  avif: K("avif", "image/avif", "AVIF image", ["avif"], true),
  heic: K("heic", "image/heic", "HEIC image", ["heic", "heif"], true),
  heif: K("heif", "image/heif", "HEIF image", ["heif", "heic"], true),
  bmp: K("bmp", "image/bmp", "BMP image", ["bmp", "dib"], true),
  tiff: K("tiff", "image/tiff", "TIFF image", ["tif", "tiff"], true),
  svg: K("svg", "image/svg+xml", "SVG drawing", ["svg"], true),
  ico: K("ico", "image/x-icon", "Icon", ["ico"], true),
  pdf: K("pdf", "application/pdf", "PDF document", ["pdf"]),
  zip: K("zip", "application/zip", "ZIP archive (also .docx, .xlsx, .pptx, .epub, .apk)", ["zip", "docx", "xlsx", "pptx", "odt", "epub", "jar", "apk"]),
  gzip: K("gzip", "application/gzip", "Gzip archive", ["gz", "tgz"]),
  "7z": K("7z", "application/x-7z-compressed", "7-Zip archive", ["7z"]),
  rar: K("rar", "application/vnd.rar", "RAR archive", ["rar"]),
  mp4: K("mp4", "video/mp4", "MP4 video or audio", ["mp4", "m4v", "m4a"]),
  mov: K("mov", "video/quicktime", "QuickTime video", ["mov"]),
  webm: K("webm", "video/webm", "WebM or Matroska video", ["webm", "mkv"]),
  mp3: K("mp3", "audio/mpeg", "MP3 audio", ["mp3"]),
  wav: K("wav", "audio/wav", "WAV audio", ["wav"]),
  ogg: K("ogg", "audio/ogg", "Ogg audio", ["ogg", "oga", "opus"]),
  flac: K("flac", "audio/flac", "FLAC audio", ["flac"]),
  text: K("text", "text/plain", "Text", ["txt", "csv", "json", "md"]),
  unknown: K("unknown", "application/octet-stream", "Unknown type", []),
};

/** ISO-BMFF (HEIF/AVIF/MP4/MOV) brand list from the ftyp box. */
export function ftypBrands(b: Uint8Array): string[] | null {
  if (ascii(b, 4, 4) !== "ftyp") return null;
  const size = u32be(b, 0);
  if (size === null || size < 16) return null;
  const brands = [ascii(b, 8, 4)];
  for (let o = 16; o + 4 <= Math.min(size, b.length); o += 4) brands.push(ascii(b, o, 4));
  return brands;
}

function looksLikeText(b: Uint8Array): boolean {
  const n = Math.min(b.length, 4096);
  if (n === 0) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(b.subarray(0, n - (n === 4096 ? 4 : 0)));
  } catch {
    return false;
  }
  for (let i = 0; i < n; i++) if (b[i] === 0) return false;
  return true;
}

/** Pass at least the first 4 KB of the file (more is fine). */
export function sniff(b: Uint8Array): KindInfo {
  if (startsWith(b, [0xff, 0xd8, 0xff])) return KINDS.jpeg;
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return KINDS.png;
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return KINDS.gif;
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return KINDS.webp;
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return KINDS.wav;
  if (ascii(b, 0, 2) === "BM" && b.length > 26) return KINDS.bmp;
  if (startsWith(b, [0x49, 0x49, 0x2a, 0x00]) || startsWith(b, [0x4d, 0x4d, 0x00, 0x2a])) return KINDS.tiff;
  if (startsWith(b, [0x00, 0x00, 0x01, 0x00]) && b.length > 6 && b[4] + b[5] > 0) return KINDS.ico;
  if (ascii(b, 0, 5) === "%PDF-") return KINDS.pdf;
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04]) || startsWith(b, [0x50, 0x4b, 0x05, 0x06])) return KINDS.zip;
  if (startsWith(b, [0x1f, 0x8b])) return KINDS.gzip;
  if (startsWith(b, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) return KINDS["7z"];
  if (ascii(b, 0, 4) === "Rar!") return KINDS.rar;
  if (startsWith(b, [0x1a, 0x45, 0xdf, 0xa3])) return KINDS.webm;
  if (ascii(b, 0, 3) === "ID3" || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && b.length > 3 && (b[1] & 0x06) !== 0)) return KINDS.mp3;
  if (ascii(b, 0, 4) === "OggS") return KINDS.ogg;
  if (ascii(b, 0, 4) === "fLaC") return KINDS.flac;
  const brands = ftypBrands(b);
  if (brands) {
    if (brands.some((x) => x === "avif" || x === "avis")) return KINDS.avif;
    if (brands.some((x) => ["heic", "heix", "heim", "heis", "hevc", "hevx"].includes(x))) return KINDS.heic;
    if (brands.some((x) => x === "mif1" || x === "msf1")) return KINDS.heif;
    if (brands[0] === "qt  ") return KINDS.mov;
    return KINDS.mp4;
  }
  if (looksLikeText(b)) {
    const head = new TextDecoder().decode(b.subarray(0, 4096)).replace(/^\uFEFF/, "").trimStart();
    if (/^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return KINDS.svg;
    return KINDS.text;
  }
  return KINDS.unknown;
}

export const extensionOf = (name: string) => (/\.([^./\\]+)$/.exec(name)?.[1] ?? "").toLowerCase();

/** True when the name's extension is not one normally used for the detected kind. */
export function extensionMismatch(name: string, info: KindInfo): boolean {
  const ext = extensionOf(name);
  if (!ext || info.kind === "unknown") return false;
  if (info.kind === "text") return ["jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "avif", "bmp", "tif", "tiff", "pdf", "zip", "mp4", "mov", "mp3"].includes(ext);
  return !info.extensions.includes(ext);
}
