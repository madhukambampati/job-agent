/** Photo Studio layer model and rendering (pure; the browser composites the results). */
import * as px from "./engine";

export type Blend = "source-over" | "multiply" | "screen" | "overlay" | "darken" | "lighten" | "soft-light" | "difference";
export const BLENDS: { id: Blend; label: string }[] = [
  { id: "source-over", label: "Normal" }, { id: "multiply", label: "Multiply" }, { id: "screen", label: "Screen" }, { id: "overlay", label: "Overlay" },
  { id: "darken", label: "Darken" }, { id: "lighten", label: "Lighten" }, { id: "soft-light", label: "Soft light" }, { id: "difference", label: "Difference" },
];

export interface Layer {
  id: string;
  name: string;
  /** Always the document's size. */
  pixels: px.Pixels;
  adj: px.Adjustments;
  filter: px.FilterName;
  filterStrength: number;
  blur: number;
  sharpen: number;
  opacity: number;
  visible: boolean;
  blend: Blend;
  /** Visibility mask: 255 shows, 0 hides. Undefined means fully shown. */
  mask?: px.Mask;
  /** Editable until a pixel/geometry operation changes this layer. */
  text?: PhotoText;
}

export interface PhotoText { text: string; font: "sans-serif" | "serif" | "monospace"; size: number; color: string; outline: string; outlineWidth: number; x: number; y: number }

export interface PhotoDoc { width: number; height: number; layers: Layer[] }

let n = 0;
export const layerId = () => `layer-${++n}-${Math.random().toString(36).slice(2, 6)}`;

export function newLayer(name: string, pixels: px.Pixels): Layer {
  return { id: layerId(), name, pixels, adj: { ...px.NO_ADJUSTMENTS }, filter: "none", filterStrength: 1, blur: 0, sharpen: 0, opacity: 1, visible: true, blend: "source-over" };
}

/** Places an image centred on a transparent document-size layer, scaled to fit (never enlarged). */
export function placeCentred(src: px.Pixels, width: number, height: number): px.Pixels {
  const size = px.fitSize(src.width, src.height, width, height);
  const scaled = size.width === src.width && size.height === src.height ? src : px.resize(src, size.width, size.height);
  const out = px.blank(width, height);
  const ox = Math.floor((width - scaled.width) / 2), oy = Math.floor((height - scaled.height) / 2);
  for (let y = 0; y < scaled.height; y++) out.data.set(scaled.data.subarray(y * scaled.width * 4, (y + 1) * scaled.width * 4), ((oy + y) * width + ox) * 4);
  return out;
}

export function hasEffects(l: Layer): boolean {
  return !px.isNeutral(l.adj) || l.filter !== "none" || l.blur > 0 || l.sharpen > 0 || !!l.mask;
}

/** The layer's pixels with its adjustments, filter, blur, sharpening and mask applied. */
export function renderLayer(l: Layer): px.Pixels {
  if (!hasEffects(l)) return l.pixels;
  let p = l.pixels;
  if (!px.isNeutral(l.adj)) p = px.adjust(p, l.adj);
  if (l.filter !== "none") p = px.filter(p, l.filter, l.filterStrength);
  if (l.blur > 0) p = px.blur(p, l.blur);
  if (l.sharpen > 0) p = px.sharpen(p, l.sharpen);
  if (l.mask) {
    p = p === l.pixels ? px.clone(p) : p;
    for (let i = 0; i < l.mask.data.length; i++) p.data[i * 4 + 3] = (p.data[i * 4 + 3] * l.mask.data[i]) / 255;
  }
  return p;
}

/** Applies a geometry change to every layer and mask. */
export function transformDoc(doc: PhotoDoc, fn: (p: px.Pixels) => px.Pixels): PhotoDoc {
  const layers = doc.layers.map((l) => {
    const pixels = fn(l.pixels);
    let mask = l.mask;
    if (mask) {
      const asPx: px.Pixels = { width: mask.width, height: mask.height, data: new Uint8ClampedArray(mask.width * mask.height * 4) };
      for (let i = 0; i < mask.data.length; i++) asPx.data[i * 4 + 3] = mask.data[i];
      const t = fn(asPx);
      mask = { width: t.width, height: t.height, data: new Uint8Array(t.width * t.height) };
      for (let i = 0; i < mask.data.length; i++) mask.data[i] = t.data[i * 4 + 3];
    }
    return { ...l, pixels, mask, text: undefined };
  });
  return { width: layers[0].pixels.width, height: layers[0].pixels.height, layers };
}
