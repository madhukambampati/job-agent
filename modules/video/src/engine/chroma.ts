import type { ChromaKey } from "./project";

/**
 * Green-screen keying on RGBA pixels, in place. Distance is measured in chroma (colour without
 * brightness, YCbCr), so shadows on the backdrop are keyed too. Pixels within `tolerance` become
 * transparent; the next `softness` band fades; remaining pixels near the key colour lose that tint
 * (spill suppression).
 */
export function chromaKey(data: Uint8ClampedArray, key: ChromaKey): void {
  const [kr, kg, kb] = key.color;
  const ky = Math.max(1, 0.299 * kr + 0.587 * kg + 0.114 * kb);
  const kcb = -0.168736 * kr - 0.331264 * kg + 0.5 * kb, kcr = 0.5 * kr - 0.418688 * kg - 0.081312 * kb;
  const km = Math.max(1, Math.hypot(kcb, kcr));
  // Thresholds are relative to the key's chroma at the pixel's brightness.
  const tol = key.tolerance * 1.5, soft = Math.max(0.01, key.softness * 1.5);
  const greenish = kg > kr && kg > kb, blueish = kb > kr && kb > kg;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    // A darker (shadowed) backdrop has proportionally less chroma, so scale the key to this brightness.
    const s = Math.min(1.5, Math.max(0.2, y / ky));
    const cb = -0.168736 * r - 0.331264 * g + 0.5 * b, cr = 0.5 * r - 0.418688 * g - 0.081312 * b;
    const d = Math.hypot(cb - kcb * s, cr - kcr * s) / (km * s);
    if (d < tol) { data[i + 3] = 0; continue; }
    if (d < tol + soft) data[i + 3] = Math.round(data[i + 3]! * ((d - tol) / soft));
    if (greenish && g > (r + b) / 2) data[i + 1] = Math.round(Math.max((r + b) / 2, g - (g - Math.max(r, b)) * 0.8));
    else if (blueish && b > (r + g) / 2) data[i + 2] = Math.round(Math.max((r + g) / 2, b - (b - Math.max(r, g)) * 0.8));
  }
}

/** Average colour of a border band around an image: a good default key colour for a backdrop. */
export function borderColour(data: Uint8ClampedArray, w: number, h: number): [number, number, number] {
  let r = 0, g = 0, b = 0, n = 0;
  const band = Math.max(1, Math.round(Math.min(w, h) * 0.04));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= band && x < w - band && y >= band && y < h - band) continue;
    const i = (y * w + x) * 4;
    r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; n++;
  }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : [0, 255, 0];
}
