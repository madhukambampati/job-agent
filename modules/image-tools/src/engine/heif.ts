import { ascii, u16be, u32be } from "./bytes";

/**
 * ISO base media file format (HEIF/HEIC/AVIF) reader: just enough to find the primary image's
 * size, rotation and mirroring, whether it has an alpha plane, and where its EXIF and XMP items
 * are. Never decodes pixels.
 */

interface Box {
  type: string;
  /** Offset of the box payload (after the header). */
  start: number;
  end: number;
}

const MAX_BOXES = 10000;

function boxes(b: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let o = from;
  while (o + 8 <= to && out.length < MAX_BOXES) {
    let size = u32be(b, o)!;
    const type = ascii(b, o + 4, 4);
    let header = 8;
    if (size === 1) {
      const hi = u32be(b, o + 8), lo = u32be(b, o + 12);
      if (hi === null || lo === null || hi > 0x1fffff) break;
      size = hi * 2 ** 32 + lo;
      header = 16;
    } else if (size === 0) size = to - o;
    if (size < header || o + size > to) break;
    out.push({ type, start: o + header, end: o + size });
    o += size;
  }
  return out;
}

const child = (b: Uint8Array, box: Box, type: string, fullBox = false) => boxes(b, box.start + (fullBox ? 4 : 0), box.end).find((x) => x.type === type);

export interface HeifInfo {
  width: number;
  height: number;
  /** Counter-clockwise rotation in degrees from the irot property. */
  rotation: 0 | 90 | 180 | 270;
  mirror: "none" | "vertical-axis" | "horizontal-axis";
  hasAlpha: boolean;
  hasIcc: boolean;
  /** Offset of the TIFF header of the EXIF item inside the file, if any. */
  exifTiffStart: number | null;
  /** Byte ranges of metadata items (EXIF, XMP), for reporting. */
  metadataItems: string[];
  imageCount: number;
}

function readSized(b: Uint8Array, o: number, size: number): number | null {
  if (size === 0) return 0;
  if (size === 4) return u32be(b, o);
  if (size === 8) {
    const hi = u32be(b, o), lo = u32be(b, o + 4);
    return hi === null || lo === null || hi > 0x1fffff ? null : hi * 2 ** 32 + lo;
  }
  if (size === 2) return u16be(b, o);
  return null;
}

/** Extent start offset for each item, from the iloc box (construction method 0 only). */
function itemLocations(b: Uint8Array, iloc: Box): Map<number, number> {
  const out = new Map<number, number>();
  const v = b[iloc.start];
  let o = iloc.start + 4;
  const s1 = b[o], s2 = b[o + 1];
  const offSize = s1 >> 4, lenSize = s1 & 15, baseSize = s2 >> 4, idxSize = v >= 1 ? s2 & 15 : 0;
  o += 2;
  const count = v < 2 ? u16be(b, o) : u32be(b, o);
  o += v < 2 ? 2 : 4;
  if (count === null) return out;
  for (let i = 0; i < count && o < iloc.end; i++) {
    const id = v < 2 ? u16be(b, o) : u32be(b, o);
    o += v < 2 ? 2 : 4;
    let method = 0;
    if (v >= 1) {
      method = (u16be(b, o) ?? 0) & 15;
      o += 2;
    }
    o += 2; // data_reference_index
    const base = readSized(b, o, baseSize);
    o += baseSize;
    const extents = u16be(b, o);
    o += 2;
    if (id === null || base === null || extents === null) break;
    for (let e = 0; e < extents; e++) {
      o += idxSize;
      const off = readSized(b, o, offSize);
      o += offSize + lenSize;
      if (e === 0 && off !== null && method === 0) out.set(id, base + off);
    }
  }
  return out;
}

export function readHeif(b: Uint8Array): HeifInfo | null {
  const top = boxes(b, 0, b.length);
  const meta = top.find((x) => x.type === "meta");
  if (!meta) return null;
  const metaChildren = boxes(b, meta.start + 4, meta.end);
  const find = (t: string) => metaChildren.find((x) => x.type === t);

  const pitm = find("pitm");
  const primary = pitm ? (b[pitm.start] === 0 ? u16be(b, pitm.start + 4) : u32be(b, pitm.start + 4)) : null;

  // Item types (and MIME content types) from iinf.
  const items = new Map<number, { type: string; contentType: string }>();
  const iinf = find("iinf");
  if (iinf) {
    const v = b[iinf.start];
    for (const infe of boxes(b, iinf.start + 4 + (v === 0 ? 2 : 4), iinf.end).filter((x) => x.type === "infe")) {
      const iv = b[infe.start];
      if (iv < 2) continue;
      let o = infe.start + 4;
      const id = iv === 2 ? u16be(b, o) : u32be(b, o);
      o += (iv === 2 ? 2 : 4) + 2;
      const type = ascii(b, o, 4);
      o += 4;
      while (o < infe.end && b[o] !== 0) o++; // item_name
      o++;
      let contentType = "";
      if (type === "mime") while (o < infe.end && b[o] !== 0) contentType += String.fromCharCode(b[o++]);
      if (id !== null) items.set(id, { type, contentType });
    }
  }

  // Properties and their associations.
  const iprp = find("iprp");
  const ipco = iprp && child(b, iprp, "ipco");
  const props = ipco ? boxes(b, ipco.start, ipco.end) : [];
  const assoc = new Map<number, number[]>();
  const ipma = iprp && child(b, iprp, "ipma");
  if (ipma) {
    const v = b[ipma.start], flags = b[ipma.start + 3];
    let o = ipma.start + 4;
    const n = u32be(b, o) ?? 0;
    o += 4;
    for (let i = 0; i < n && o < ipma.end; i++) {
      const id = v < 1 ? u16be(b, o) : u32be(b, o);
      o += v < 1 ? 2 : 4;
      const k = b[o++];
      const list: number[] = [];
      for (let j = 0; j < k; j++) {
        if (flags & 1) {
          list.push((u16be(b, o) ?? 0) & 0x7fff);
          o += 2;
        } else list.push(b[o++] & 0x7f);
      }
      if (id !== null) assoc.set(id, list);
    }
  }
  const propsOf = (id: number) => (assoc.get(id) ?? []).map((i) => props[i - 1]).filter(Boolean);

  const ispeSize = (p: Box) => ({ w: u32be(b, p.start + 4) ?? 0, h: u32be(b, p.start + 8) ?? 0 });
  let width = 0, height = 0, rotation: HeifInfo["rotation"] = 0, mirror: HeifInfo["mirror"] = "none";
  const primaryProps = primary !== null ? propsOf(primary) : [];
  const ispe = primaryProps.find((p) => p.type === "ispe");
  if (ispe) ({ w: width, h: height } = ispeSize(ispe));
  else {
    // No association data: fall back to the largest ispe (thumbnails and grid tiles are smaller).
    for (const p of props.filter((x) => x.type === "ispe")) {
      const s = ispeSize(p);
      if (s.w * s.h > width * height) ({ w: width, h: height } = s);
    }
  }
  // Clean aperture: the visible part of a padded coded image (HEVC pads to 8 or 16 pixels).
  const clap = primaryProps.find((p) => p.type === "clap");
  if (clap) {
    const wN = u32be(b, clap.start) ?? 0, wD = u32be(b, clap.start + 4) ?? 0;
    const hN = u32be(b, clap.start + 8) ?? 0, hD = u32be(b, clap.start + 12) ?? 0;
    if (wD && hD) {
      const cw = Math.round(wN / wD), ch = Math.round(hN / hD);
      if (cw > 0 && ch > 0 && cw <= width && ch <= height) {
        width = cw;
        height = ch;
      }
    }
  }
  const irot = (primaryProps.length ? primaryProps : props).find((p) => p.type === "irot");
  if (irot) rotation = (((b[irot.start] & 3) * 90) as HeifInfo["rotation"]);
  const imir = (primaryProps.length ? primaryProps : props).find((p) => p.type === "imir");
  if (imir) mirror = b[imir.start] & 1 ? "horizontal-axis" : "vertical-axis";

  const hasAlpha = props.some((p) => {
    if (p.type !== "auxC") return false;
    const urn = ascii(b, p.start + 4, Math.min(80, p.end - p.start - 4));
    return /alpha|auxid:1/i.test(urn);
  });
  const hasIcc = props.some((p) => p.type === "colr" && ["prof", "rICC"].includes(ascii(b, p.start, 4)));

  const iloc = find("iloc");
  const locs = iloc ? itemLocations(b, iloc) : new Map<number, number>();
  let exifTiffStart: number | null = null;
  const metadataItems: string[] = [];
  let imageCount = 0;
  for (const [id, it] of items) {
    if (it.type === "Exif") {
      metadataItems.push("EXIF");
      const at = locs.get(id);
      if (at !== undefined) {
        const skip = u32be(b, at);
        if (skip !== null && at + 4 + skip < b.length) exifTiffStart = at + 4 + skip;
      }
    } else if (it.type === "mime" && /rdf\+xml/.test(it.contentType)) metadataItems.push("XMP");
    else if (["hvc1", "av01", "grid", "iden", "jpeg"].includes(it.type)) imageCount++;
  }
  if (!width || !height) return null;
  return { width, height, rotation, mirror, hasAlpha, hasIcc, exifTiffStart, metadataItems, imageCount };
}
