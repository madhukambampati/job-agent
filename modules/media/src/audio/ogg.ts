/**
 * Ogg Opus file writer (RFC 3533 pages, RFC 7845 Opus mapping). The Opus packets themselves come
 * from the browser's WebCodecs AudioEncoder; this only wraps them in a standard .opus/.ogg file.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

/** Ogg's CRC-32 (polynomial 0x04c11db7, no reflection, initial 0). */
export function oggCrc(bytes: Uint8Array): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) ^ bytes[i]!) & 0xff]!) >>> 0;
  return crc >>> 0;
}

export interface OggPage {
  headerType: number;
  granule: bigint;
  serial: number;
  sequence: number;
  packets: Uint8Array[];
}

/** One page holding whole packets (each must be < 255 × 255 bytes in total per page). */
export function oggPage(p: OggPage): Uint8Array {
  const lacing: number[] = [];
  for (const pk of p.packets) {
    let n = pk.length;
    while (n >= 255) { lacing.push(255); n -= 255; }
    lacing.push(n);
  }
  if (lacing.length > 255) throw new Error("Too many packets for one Ogg page.");
  const body = p.packets.reduce((s, x) => s + x.length, 0);
  const out = new Uint8Array(27 + lacing.length + body), v = new DataView(out.buffer);
  out.set([0x4f, 0x67, 0x67, 0x53], 0); // "OggS"
  out[4] = 0; out[5] = p.headerType;
  v.setBigUint64(6, p.granule, true);
  v.setUint32(14, p.serial, true);
  v.setUint32(18, p.sequence, true);
  out[26] = lacing.length;
  out.set(lacing, 27);
  let o = 27 + lacing.length;
  for (const pk of p.packets) { out.set(pk, o); o += pk.length; }
  v.setUint32(22, oggCrc(out), true);
  return out;
}

export function opusHead(channels: number, preSkip: number, inputRate: number): Uint8Array {
  const b = new Uint8Array(19), v = new DataView(b.buffer);
  b.set(new TextEncoder().encode("OpusHead"), 0);
  b[8] = 1; b[9] = channels;
  v.setUint16(10, preSkip, true);
  v.setUint32(12, inputRate, true);
  v.setInt16(16, 0, true);
  b[18] = 0; // mapping family 0: mono or stereo
  return b;
}

export function opusTags(vendor = "browser WebCodecs"): Uint8Array {
  const vend = new TextEncoder().encode(vendor);
  const b = new Uint8Array(8 + 4 + vend.length + 4), v = new DataView(b.buffer);
  b.set(new TextEncoder().encode("OpusTags"), 0);
  v.setUint32(8, vend.length, true);
  b.set(vend, 12);
  v.setUint32(12 + vend.length, 0, true);
  return b;
}

/**
 * Builds an Ogg Opus file from encoded packets. Granule positions count 48 kHz samples including
 * the pre-skip; the last page's granule trims padding so players stop at the exact length.
 */
export function muxOggOpus(packets: { data: Uint8Array; samples48k: number }[], channels: number, inputRate: number, totalSamples48k: number, preSkip = 312, serial = 0x5a17c0de): Uint8Array {
  const pages: Uint8Array[] = [];
  let seq = 0;
  pages.push(oggPage({ headerType: 2, granule: 0n, serial, sequence: seq++, packets: [opusHead(channels, preSkip, inputRate)] }));
  pages.push(oggPage({ headerType: 0, granule: 0n, serial, sequence: seq++, packets: [opusTags()] }));
  let granule = preSkip, batch: Uint8Array[] = [], batchSize = 0;
  const end = BigInt(preSkip + totalSamples48k);
  for (let i = 0; i < packets.length; i++) {
    const pk = packets[i]!;
    batch.push(pk.data); batchSize += Math.ceil((pk.data.length + 1) / 255);
    granule += pk.samples48k;
    const last = i === packets.length - 1;
    if (last || batch.length >= 50 || batchSize > 200) {
      const g = BigInt(granule);
      pages.push(oggPage({ headerType: last ? 4 : 0, granule: last && g > end ? end : g, serial, sequence: seq++, packets: batch }));
      batch = []; batchSize = 0;
    }
  }
  const out = new Uint8Array(pages.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of pages) { out.set(p, o); o += p.length; }
  return out;
}

/** Reads the pages back (for tests and checks): header type, granule, packets. */
export function readOggPages(bytes: Uint8Array): (OggPage & { crcOk: boolean })[] {
  const out: (OggPage & { crcOk: boolean })[] = [];
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 0;
  while (o + 27 <= bytes.length) {
    if (bytes[o] !== 0x4f || bytes[o + 1] !== 0x67 || bytes[o + 2] !== 0x67 || bytes[o + 3] !== 0x53) throw new Error("Not an Ogg page.");
    const segs = bytes[o + 26]!, lacing = bytes.subarray(o + 27, o + 27 + segs);
    let p = o + 27 + segs, cur = 0;
    const packets: Uint8Array[] = [];
    for (const l of lacing) { cur += l; if (l < 255) { packets.push(bytes.slice(p, p + cur)); p += cur; cur = 0; } }
    const page = bytes.slice(o, p);
    const stored = v.getUint32(o + 22, true);
    page.fill(0, 22, 26);
    out.push({ headerType: bytes[o + 5]!, granule: v.getBigUint64(o + 6, true), serial: v.getUint32(o + 14, true), sequence: v.getUint32(o + 18, true), packets, crcOk: oggCrc(page) === stored });
    o = p;
  }
  return out;
}
