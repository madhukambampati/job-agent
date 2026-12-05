import { u16le, u32le } from "./bytes";

/**
 * Lists a ZIP's contents from its central directory without decompressing anything, and flags
 * archives that would expand enormously ("zip bombs"), are encrypted, or contain unsafe paths.
 */

export interface ZipEntry {
  name: string;
  compressedSize: number;
  size: number;
  encrypted: boolean;
  directory: boolean;
  /** "../" or absolute paths, which could write outside the target folder when extracted. */
  unsafePath: boolean;
}

export interface ZipListing {
  entries: ZipEntry[];
  /** Total entries according to the archive (may exceed `entries` when the list was capped). */
  totalEntries: number;
  totalSize: number;
  totalCompressed: number;
  warnings: string[];
}

export const MAX_LISTED = 2000;
/** Expansion ratio above which an archive is flagged. Ordinary archives rarely exceed 20×. */
export const BOMB_RATIO = 100;

export function listZip(b: Uint8Array): ZipListing | null {
  // End of central directory: last 22 bytes, plus up to 65,535 bytes of comment.
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (b[i] === 0x50 && b[i + 1] === 0x4b && b[i + 2] === 0x05 && b[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;
  const warnings: string[] = [];
  let total = u16le(b, eocd + 10)!;
  let cdOffset = u32le(b, eocd + 16)!;
  if (total === 0xffff || cdOffset === 0xffffffff) {
    // ZIP64: locator just before the EOCD points to the ZIP64 EOCD record.
    const loc = eocd - 20;
    if (loc >= 0 && u32le(b, loc) === 0x07064b50) {
      const rec = u32le(b, loc + 8)!;
      if (u32le(b, rec) === 0x06064b50) {
        total = Math.min(u32le(b, rec + 32)!, 1e9);
        cdOffset = u32le(b, rec + 48)!;
      }
    }
  }
  const entries: ZipEntry[] = [];
  let totalSize = 0, totalCompressed = 0;
  let o = cdOffset;
  const decoder = new TextDecoder();
  for (let i = 0; i < total && o + 46 <= b.length; i++) {
    if (u32le(b, o) !== 0x02014b50) {
      warnings.push("The archive's table of contents is damaged; the list may be incomplete.");
      break;
    }
    const flags = u16le(b, o + 8)!;
    let compressedSize = u32le(b, o + 20)!, size = u32le(b, o + 24)!;
    const nameLen = u16le(b, o + 28)!, extraLen = u16le(b, o + 30)!, commentLen = u16le(b, o + 32)!;
    const name = decoder.decode(b.subarray(o + 46, o + 46 + nameLen));
    // ZIP64 extra field carries real sizes when the 32-bit ones are 0xFFFFFFFF.
    if (size === 0xffffffff || compressedSize === 0xffffffff) {
      let e = o + 46 + nameLen;
      const end = e + extraLen;
      while (e + 4 <= end) {
        const id = u16le(b, e)!, len = u16le(b, e + 2)!;
        if (id === 1) {
          let p = e + 4;
          if (size === 0xffffffff) {
            size = u32le(b, p)! + u32le(b, p + 4)! * 2 ** 32;
            p += 8;
          }
          if (compressedSize === 0xffffffff) compressedSize = u32le(b, p)! + u32le(b, p + 4)! * 2 ** 32;
          break;
        }
        e += 4 + len;
      }
    }
    totalSize += size;
    totalCompressed += compressedSize;
    if (entries.length < MAX_LISTED) {
      entries.push({
        name,
        compressedSize,
        size,
        encrypted: Boolean(flags & 1),
        directory: name.endsWith("/"),
        unsafePath: /(^|[\\/])\.\.([\\/]|$)/.test(name) || /^([\\/]|[a-zA-Z]:)/.test(name),
      });
    }
    o += 46 + nameLen + extraLen + commentLen;
  }
  if (total > MAX_LISTED) warnings.push(`Only the first ${MAX_LISTED.toLocaleString()} of ${total.toLocaleString()} entries are listed.`);
  if (totalCompressed > 0 && totalSize / totalCompressed > BOMB_RATIO) warnings.push(`Would expand ${Math.round(totalSize / totalCompressed).toLocaleString()}× when extracted. Archives like this ("zip bombs") can fill your disk.`);
  if (entries.some((e) => e.encrypted)) warnings.push("Some files are password-protected.");
  if (entries.some((e) => e.unsafePath)) warnings.push("Some paths point outside the archive folder (../ or absolute paths). Extracting it could overwrite other files.");
  return { entries, totalEntries: total, totalSize, totalCompressed, warnings };
}
