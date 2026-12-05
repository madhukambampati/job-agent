import { ascii } from "./bytes";

/**
 * Minimal TIFF/EXIF reader: walks IFD0, the EXIF sub-IFD and the GPS sub-IFD and returns the tags
 * people care about (camera, dates, location, software, owner). Bounds-checked throughout: a
 * malformed or hostile file yields fewer tags, never an exception or a runaway loop.
 */

export type ExifValue = string | number | number[];

export interface ExifData {
  /** Tag name → value, for tags in the dictionary below. */
  tags: Record<string, ExifValue>;
  orientation: number | null;
  /** Resolution in dots per inch, from XResolution/YResolution/ResolutionUnit. */
  dpi: { x: number; y: number } | null;
  /** Decimal degrees, when the GPS IFD has a usable position. */
  gps: { latitude: number; longitude: number } | null;
  hasGpsIfd: boolean;
  /** Byte offsets (relative to the TIFF header) of the resolution and orientation values, for in-place edits. */
  offsets: { xres?: number; yres?: number; unit?: number; orientation?: number };
  littleEndian: boolean;
}

const IFD0: Record<number, string> = {
  0x010e: "ImageDescription", 0x010f: "Make", 0x0110: "Model", 0x0112: "Orientation",
  0x011a: "XResolution", 0x011b: "YResolution", 0x0128: "ResolutionUnit", 0x0131: "Software",
  0x0132: "DateTime", 0x013b: "Artist", 0x8298: "Copyright", 0x0100: "ImageWidth", 0x0101: "ImageLength",
  0x0102: "BitsPerSample", 0x0103: "Compression", 0x0106: "PhotometricInterpretation", 0x0115: "SamplesPerPixel",
  0x0152: "ExtraSamples", 0x02bc: "XMP", 0x8773: "ICCProfile",
};
const EXIF_IFD: Record<number, string> = {
  0x829a: "ExposureTime", 0x829d: "FNumber", 0x8827: "ISO", 0x9003: "DateTimeOriginal", 0x9004: "DateTimeDigitized",
  0x9010: "OffsetTime", 0x9011: "OffsetTimeOriginal", 0x920a: "FocalLength", 0x9209: "Flash", 0xa002: "PixelXDimension",
  0xa003: "PixelYDimension", 0xa420: "ImageUniqueID", 0xa430: "CameraOwnerName", 0xa431: "BodySerialNumber",
  0xa433: "LensMake", 0xa434: "LensModel", 0xa435: "LensSerialNumber", 0x9286: "UserComment",
};
const GPS_IFD: Record<number, string> = {
  0x0001: "GPSLatitudeRef", 0x0002: "GPSLatitude", 0x0003: "GPSLongitudeRef", 0x0004: "GPSLongitude",
  0x0005: "GPSAltitudeRef", 0x0006: "GPSAltitude", 0x0007: "GPSTimeStamp", 0x001d: "GPSDateStamp",
};
/** Tags that identify a person, a device or a place; shown with a warning. */
export const SENSITIVE_TAGS = new Set([
  "Make", "Model", "Artist", "Copyright", "CameraOwnerName", "BodySerialNumber", "LensSerialNumber", "ImageUniqueID",
  "DateTimeOriginal", "DateTimeDigitized", "DateTime", "GPSLatitude", "GPSLongitude", "GPSAltitude", "GPSDateStamp", "GPSTimeStamp", "UserComment", "ImageDescription",
]);

const TYPE_SIZE: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 };
const MAX_ENTRIES = 1000;

export interface IfdEntry {
  tag: number;
  type: number;
  count: number;
  /** Offset (relative to TIFF start) where the value bytes live. */
  valueAt: number;
}

export class TiffReader {
  readonly le: boolean;
  constructor(readonly b: Uint8Array, readonly start: number) {
    this.le = ascii(b, start, 2) === "II";
  }
  static at(b: Uint8Array, start: number): TiffReader | null {
    const order = ascii(b, start, 2);
    if (order !== "II" && order !== "MM") return null;
    const r = new TiffReader(b, start);
    return r.u16(2) === 42 ? r : null;
  }
  private abs(o: number) {
    return this.start + o;
  }
  u16(o: number): number | null {
    const a = this.abs(o);
    if (o < 0 || a + 2 > this.b.length) return null;
    return this.le ? this.b[a] | (this.b[a + 1] << 8) : (this.b[a] << 8) | this.b[a + 1];
  }
  u32(o: number): number | null {
    const a = this.abs(o);
    if (o < 0 || a + 4 > this.b.length) return null;
    const [p, q, r, s] = this.le ? [this.b[a + 3], this.b[a + 2], this.b[a + 1], this.b[a]] : [this.b[a], this.b[a + 1], this.b[a + 2], this.b[a + 3]];
    return ((p << 24) | (q << 16) | (r << 8) | s) >>> 0;
  }
  firstIfd(): number | null {
    return this.u32(4);
  }
  entries(ifd: number): { entries: IfdEntry[]; next: number | null } {
    const n = this.u16(ifd);
    if (n === null || n > MAX_ENTRIES) return { entries: [], next: null };
    const entries: IfdEntry[] = [];
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12;
      const tag = this.u16(e), type = this.u16(e + 2), count = this.u32(e + 4);
      if (tag === null || type === null || count === null) break;
      const size = (TYPE_SIZE[type] ?? 0) * count;
      if (!size) continue;
      const valueAt = size <= 4 ? e + 8 : this.u32(e + 8);
      if (valueAt === null || this.abs(valueAt) + size > this.b.length) continue;
      entries.push({ tag, type, count, valueAt });
    }
    return { entries, next: this.u32(ifd + 2 + n * 12) };
  }
  value(e: IfdEntry): ExifValue | null {
    const { type, count, valueAt } = e;
    if (type === 2) {
      let s = "";
      for (let i = 0; i < count; i++) {
        const c = this.b[this.abs(valueAt + i)];
        if (c === 0) break;
        s += String.fromCharCode(c);
      }
      return s.trim();
    }
    if (type === 7) return `${count} bytes`;
    const vals: number[] = [];
    const max = Math.min(count, 64);
    for (let i = 0; i < max; i++) {
      if (type === 1 || type === 6) vals.push(this.b[this.abs(valueAt + i)]);
      else if (type === 3 || type === 8) vals.push(this.u16(valueAt + i * 2) ?? 0);
      else if (type === 4 || type === 9) vals.push(this.u32(valueAt + i * 4) ?? 0);
      else if (type === 5 || type === 10) {
        const num = this.u32(valueAt + i * 8) ?? 0, den = this.u32(valueAt + i * 8 + 4) ?? 0;
        vals.push(den ? num / den : 0);
      } else return null;
    }
    return count === 1 ? vals[0] : vals;
  }
}

const dms = (v: ExifValue | undefined) => (Array.isArray(v) && v.length >= 3 ? v[0] + v[1] / 60 + v[2] / 3600 : null);

/** Reads EXIF starting at a TIFF header (`start` = offset of "II"/"MM"). Returns null if not TIFF. */
export function readExif(b: Uint8Array, start: number): ExifData | null {
  const r = TiffReader.at(b, start);
  if (!r) return null;
  const tags: Record<string, ExifValue> = {};
  const offsets: ExifData["offsets"] = {};
  let hasGpsIfd = false;
  const visited = new Set<number>();
  const walk = (ifd: number | null, dict: Record<number, string>, isIfd0: boolean) => {
    if (ifd === null || ifd === 0 || visited.has(ifd)) return;
    visited.add(ifd);
    const { entries } = r.entries(ifd);
    for (const e of entries) {
      if (isIfd0 && e.tag === 0x8769) walk(r.u32(e.valueAt), EXIF_IFD, false);
      else if (isIfd0 && e.tag === 0x8825) {
        hasGpsIfd = true;
        walk(r.u32(e.valueAt), GPS_IFD, false);
      } else if (dict[e.tag]) {
        const name = dict[e.tag];
        const v = name === "XMP" || name === "ICCProfile" ? `${e.count} bytes` : r.value(e);
        if (v !== null && v !== "") tags[name] = v;
        if (isIfd0 && e.tag === 0x011a && e.type === 5) offsets.xres = e.valueAt;
        if (isIfd0 && e.tag === 0x011b && e.type === 5) offsets.yres = e.valueAt;
        if (isIfd0 && e.tag === 0x0128 && e.type === 3) offsets.unit = e.valueAt;
        if (isIfd0 && e.tag === 0x0112 && e.type === 3) offsets.orientation = e.valueAt;
      }
    }
  };
  walk(r.firstIfd(), IFD0, true);
  const o = tags.Orientation;
  const orientation = typeof o === "number" && o >= 1 && o <= 8 ? o : null;
  let dpi: ExifData["dpi"] = null;
  const xr = tags.XResolution, yr = tags.YResolution, unit = tags.ResolutionUnit ?? 2;
  if (typeof xr === "number" && xr > 0 && (unit === 2 || unit === 3)) {
    const f = unit === 3 ? 2.54 : 1;
    dpi = { x: xr * f, y: (typeof yr === "number" && yr > 0 ? yr : xr) * f };
  }
  let gps: ExifData["gps"] = null;
  const lat = dms(tags.GPSLatitude), lon = dms(tags.GPSLongitude);
  if (lat !== null && lon !== null && Number.isFinite(lat) && Number.isFinite(lon)) {
    gps = { latitude: tags.GPSLatitudeRef === "S" ? -lat : lat, longitude: tags.GPSLongitudeRef === "W" ? -lon : lon };
  }
  return { tags, orientation, dpi, gps, hasGpsIfd, offsets, littleEndian: r.le };
}

/** Builds a minimal EXIF block (TIFF header + IFD0 with only Orientation), for keeping orientation after stripping. */
export function orientationOnlyExif(orientation: number): Uint8Array {
  // "MM" big-endian, IFD at 8, one entry: 0x0112 SHORT count 1 value, next IFD 0.
  return new Uint8Array([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation & 0xff, 0, 0, 0, 0, 0, 0]);
}
