/** Output file naming and size formatting. */

export const OUTPUT_EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/avif": "avif", "image/bmp": "bmp", "image/tiff": "tif" };

export function baseName(name: string): string {
  const leaf = name.split(/[\\/]/).pop() ?? name;
  const i = leaf.lastIndexOf(".");
  return (i > 0 ? leaf.slice(0, i) : leaf) || "image";
}

/** Replaces the extension and adds an optional suffix: photo.HEIC → photo.jpg, photo-resized.jpg. */
export function outputName(name: string, ext: string, suffix = ""): string {
  // Control characters and the characters Windows forbids in file names.
  // eslint-disable-next-line no-control-regex
  const safe = baseName(name).replace(/[\u0000-\u001f<>:"/\\|?*]/g, "_").slice(0, 120);
  return `${safe}${suffix}.${ext}`;
}

/** Makes names unique within a ZIP: a.jpg, a (2).jpg, a (3).jpg. Case-insensitive, as on Windows and macOS. */
export function uniqueNames(names: readonly string[]): string[] {
  const seen = new Map<string, number>();
  const taken = new Set<string>();
  return names.map((n) => {
    let candidate = n;
    const key = () => candidate.toLowerCase();
    if (taken.has(key())) {
      const i = n.lastIndexOf(".");
      const stem = i > 0 ? n.slice(0, i) : n, ext = i > 0 ? n.slice(i) : "";
      let k = seen.get(n.toLowerCase()) ?? 1;
      do candidate = `${stem} (${++k})${ext}`;
      while (taken.has(key()));
      seen.set(n.toLowerCase(), k);
    }
    taken.add(key());
    return candidate;
  });
}

/** 1,474 bytes → "1.4 KB" (1 KB = 1024 bytes, the convention most upload forms use). */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} bytes`;
  const units = ["KB", "MB", "GB"];
  let v = n / 1024, u = 0;
  while (v >= 1024 && u < units.length - 1) {
    v /= 1024;
    u++;
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, "")} ${units[u]}`;
}

/** Signed change as a percentage of the original: -42% means 42% smaller. */
export function sizeChange(before: number, after: number): string {
  if (!before) return "";
  const p = Math.round(((after - before) / before) * 100);
  return p === 0 ? "same size" : `${p > 0 ? "+" : "−"}${Math.abs(p)}%`;
}
