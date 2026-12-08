/**
 * Whether a file ends the way a complete file of its kind must (QA audit: a JPEG cut off part-way
 * used to look valid because only its header was read). Formats are checked by their end marker;
 * a little padding after it (some cameras and uploads add zeros) is allowed. null: not checked.
 */
export function looksComplete(b: Uint8Array, kind: string): boolean | null {
  // Ignore up to 4 KB of trailing zero, space or newline padding.
  let end = b.length;
  while (end > 0 && b.length - end < 4096 && (b[end - 1] === 0 || b[end - 1] === 0x20 || b[end - 1] === 0x0a || b[end - 1] === 0x0d)) end--;
  const tail = (n: number) => b.subarray(Math.max(0, end - n), end);
  switch (kind) {
    case "jpeg": {
      const t = tail(2);
      return t.length === 2 && t[0] === 0xff && t[1] === 0xd9;
    }
    case "png": {
      // The last chunk is IEND: length 0, "IEND", then its CRC (ae 42 60 82).
      const t = tail(8);
      return t.length === 8 && t[0] === 0x49 && t[1] === 0x45 && t[2] === 0x4e && t[3] === 0x44 && t[4] === 0xae && t[5] === 0x42 && t[6] === 0x60 && t[7] === 0x82;
    }
    case "gif":
      return tail(1)[0] === 0x3b;
    case "pdf":
      return new TextDecoder("latin1").decode(tail(1024)).includes("%%EOF");
    default:
      return null;
  }
}
