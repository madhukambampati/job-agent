import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Field, inputClass, requestOfflineStartup } from "@platform/ui";
import * as X from "../engine/effects";
import { OUTPUT_EXT, baseName, outputName } from "../engine";
import { decodeImage, loadFile, type LoadedFile } from "../browser/decode";
import { encode, render, type OutputFormat } from "../browser/render";
import { makeZip } from "../browser/zip";
import { FilePicker } from "../components/FilePicker";
import { BatchList, BatchStatus, DownloadAll } from "../components/Results";
import { useBatch, type BatchResult } from "../components/batch";
import { defaultOutput, OutputOptions, sameFormat, useSupportedOutputs } from "../components/OutputOptions";
import { describeImage } from "./ImageConverter";

interface Pic { name: string; bitmap: ImageBitmap }
type V = Record<string, string | number | boolean | Pic | null>;
type Opt =
  | { key: string; label: string; type: "range"; min: number; max: number; step?: number; default: number; unit?: string }
  | { key: string; label: string; type: "color"; default: string }
  | { key: string; label: string; type: "select"; choices: [string, string][]; default: string }
  | { key: string; label: string; type: "check"; default: boolean }
  | { key: string; label: string; type: "text"; default: string }
  | { key: string; label: string; type: "image"; default: null };

interface Effect {
  options: Opt[];
  /** Output keeps transparency: PNG by default and JPG gets no background fill. */
  transparent?: boolean;
  suffix: string;
  /** `scale` is preview size / full size, for options measured in pixels. */
  pixels?: (img: X.Img, v: V, scale: number) => X.Img;
  canvas?: (c: HTMLCanvasElement, v: V, scale: number) => void;
  /** Several output files from one image, delivered as a ZIP. */
  files?: (img: X.Img, v: V, name: string, enc: (i: X.Img, f?: OutputFormat) => Promise<Blob>) => Promise<{ name: string; blob: Blob }[]>;
  note?: string;
}

const px = (v: V, k: string, scale: number) => Math.max(0, Math.round(Number(v[k]) * scale));

export const EFFECTS: Record<string, Effect> = {
  "grayscale-image": {
    suffix: "-grey",
    options: [{ key: "style", label: "Style", type: "select", choices: [["grey", "Greyscale"], ["bw", "Black and white (two tones)"]], default: "grey" }, { key: "level", label: "Black and white threshold", type: "range", min: 1, max: 254, default: 128 }],
    pixels: (i, v) => (v.style === "bw" ? X.threshold(i, Number(v.level)) : X.grayscale(i)),
  },
  "invert-image": { suffix: "-inverted", options: [], pixels: (i) => X.invert(i) },
  "sepia-image": { suffix: "-sepia", options: [{ key: "amount", label: "Strength", type: "range", min: 0, max: 100, default: 100, unit: "%" }], pixels: (i, v) => X.sepia(i, Number(v.amount) / 100) },
  "adjust-image": {
    suffix: "-adjusted",
    options: [{ key: "brightness", label: "Brightness", type: "range", min: -100, max: 100, default: 10 }, { key: "contrast", label: "Contrast", type: "range", min: -100, max: 100, default: 10 }, { key: "saturation", label: "Saturation", type: "range", min: -100, max: 100, default: 10 }],
    pixels: (i, v) => X.adjust(i, { brightness: Number(v.brightness), contrast: Number(v.contrast), saturation: Number(v.saturation) }),
  },
  "blur-image": { suffix: "-blurred", options: [{ key: "radius", label: "Blur radius", type: "range", min: 1, max: 60, default: 8, unit: " px" }], pixels: (i, v, s) => X.blur(i, px(v, "radius", s)), note: "Blur is not a safe way to hide text or faces: use Pixelate with large blocks or a solid box (Redact)." },
  "sharpen-image": { suffix: "-sharpened", options: [{ key: "amount", label: "Strength", type: "range", min: 10, max: 300, default: 80, unit: "%" }, { key: "radius", label: "Radius", type: "range", min: 1, max: 5, default: 1, unit: " px" }], pixels: (i, v, s) => X.sharpen(i, Number(v.amount) / 100, Math.max(1, px(v, "radius", s))), note: "Sharpening can't recover detail that isn't there; too much adds halos." },
  "pixelate-image": { suffix: "-pixelated", options: [{ key: "size", label: "Block size", type: "range", min: 2, max: 120, default: 16, unit: " px" }], pixels: (i, v, s) => X.pixelate(i, Math.max(1, px(v, "size", s))), note: "To hide text, use blocks larger than the letters: small blocks can sometimes be reversed." },
  "add-border-to-image": {
    suffix: "-border",
    options: [{ key: "width", label: "Border width", type: "range", min: 1, max: 400, default: 40, unit: " px" }, { key: "color", label: "Colour", type: "color", default: "#ffffff" }],
    pixels: (i, v, s) => { const w = px(v, "width", s); return X.pad(i, { top: w, right: w, bottom: w, left: w, color: String(v.color) }); },
  },
  "square-image": {
    suffix: "-square",
    options: [{ key: "color", label: "Fill colour", type: "color", default: "#ffffff" }, { key: "transparentFill", label: "Transparent fill (PNG)", type: "check", default: false }],
    pixels: (i, v) => X.pad(i, { ...X.squarePadding(i.width, i.height), color: v.transparentFill ? "#00000000" : String(v.color) }),
    note: "Adds space to the short sides so the whole picture fits a square (for profile photos and posts), without cropping.",
  },
  "round-image-corners": {
    suffix: "-rounded", transparent: true,
    options: [{ key: "radius", label: "Corner radius (% of the short side)", type: "range", min: 1, max: 50, default: 12, unit: "%" }],
    pixels: (i, v) => X.roundCorners(i, (Math.min(i.width, i.height) * Number(v.radius)) / 100),
    note: "50% makes a circle or pill shape. Saved as PNG to keep the transparent corners.",
  },
  "remove-background-color": {
    suffix: "-transparent", transparent: true,
    options: [{ key: "color", label: "Background colour to remove", type: "color", default: "#ffffff" }, { key: "tolerance", label: "Tolerance", type: "range", min: 0, max: 200, default: 40 }, { key: "soft", label: "Soft edge", type: "range", min: 0, max: 80, default: 20 }],
    pixels: (i, v) => X.colorToAlpha(i, String(v.color), Number(v.tolerance), Number(v.soft)),
    note: "Removes one solid colour (such as a white background behind a logo or signature). It is not AI: it can't separate a person from a busy background.",
  },
  "add-text-to-image": {
    suffix: "-text",
    options: [{ key: "text", label: "Text", type: "text", default: "© My name 2026" }, { key: "position", label: "Position", type: "select", choices: [["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["bottom", "Bottom centre"], ["top", "Top centre"], ["center", "Centre"], ["tile", "Tiled diagonally (watermark)"]], default: "bottom-right" }, { key: "size", label: "Text size (% of width)", type: "range", min: 1, max: 30, default: 5, unit: "%" }, { key: "color", label: "Colour", type: "color", default: "#ffffff" }, { key: "opacity", label: "Opacity", type: "range", min: 5, max: 100, default: 80, unit: "%" }, { key: "shadow", label: "Shadow for readability", type: "check", default: true }],
    canvas: (c, v) => {
      const ctx = c.getContext("2d")!;
      const text = String(v.text);
      if (!text.trim()) return;
      const size = Math.max(6, (c.width * Number(v.size)) / 100 / Math.max(4, text.length) * 4);
      ctx.font = `600 ${size}px system-ui, sans-serif`;
      ctx.globalAlpha = Number(v.opacity) / 100;
      ctx.fillStyle = String(v.color);
      if (v.shadow) { ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = size / 6; ctx.shadowOffsetY = size / 20; }
      const m = size * 0.6, w = ctx.measureText(text).width;
      if (v.position === "tile") {
        ctx.save(); ctx.translate(c.width / 2, c.height / 2); ctx.rotate(-Math.PI / 6);
        const d = Math.hypot(c.width, c.height);
        for (let y = -d / 2; y < d / 2; y += size * 3) for (let x = -d / 2 + ((y / (size * 3)) % 2) * w * 0.5; x < d / 2; x += w + size * 2) ctx.fillText(text, x, y);
        ctx.restore(); return;
      }
      ctx.textBaseline = v.position === "top" ? "top" : v.position === "center" ? "middle" : "alphabetic";
      const x = v.position === "bottom-left" ? m : v.position === "bottom-right" ? c.width - w - m : (c.width - w) / 2;
      const y = v.position === "top" ? m : v.position === "center" ? c.height / 2 : c.height - m;
      ctx.fillText(text, x, y);
    },
  },
  "photo-filters": {
    suffix: "-filter",
    options: [{ key: "look", label: "Filter", type: "select", choices: [["warm", "Warm"], ["cool", "Cool"], ["faded", "Faded film"], ["noir", "Strong black and white"], ["duotone", "Two colours"], ["poster", "Poster"], ["sketch", "Pencil sketch"], ["emboss", "Embossed"], ["vignette", "Dark edges"], ["grain", "Film grain"]], default: "warm" }, { key: "amount", label: "Strength", type: "range", min: 5, max: 100, default: 100, unit: "%" }, { key: "from", label: "Dark colour (Two colours)", type: "color", default: "#1b1464" }, { key: "to", label: "Light colour (Two colours)", type: "color", default: "#ffd166" }],
    pixels: (i, v) => X.filter(i, v.look as X.Filter, Number(v.amount) / 100, String(v.from), String(v.to)),
  },
  "meme-maker": {
    suffix: "-meme",
    options: [{ key: "top", label: "Top text", type: "text", default: "When the tests pass" }, { key: "bottom", label: "Bottom text", type: "text", default: "on the first try" }, { key: "size", label: "Text size", type: "range", min: 4, max: 20, default: 10, unit: "%" }, { key: "caps", label: "Capital letters", type: "check", default: true }, { key: "color", label: "Colour", type: "color", default: "#ffffff" }, { key: "edge", label: "Outline colour", type: "color", default: "#000000" }],
    canvas: (c, v) => {
      const x = c.getContext("2d")!, size = Math.max(8, (Math.min(c.width, c.height * 1.5) * Number(v.size)) / 100);
      x.textAlign = "center"; x.lineJoin = "round"; x.fillStyle = String(v.color); x.strokeStyle = String(v.edge); x.lineWidth = size / 6;
      x.font = `900 ${size}px Impact, "Arial Black", "Noto Sans Telugu", "Noto Sans Devanagari", system-ui, sans-serif`;
      const lines = (t: string) => { const out: string[] = []; let line = ""; for (const w of (v.caps ? t.toUpperCase() : t).trim().split(/\s+/)) { const next = line ? `${line} ${w}` : w; if (line && x.measureText(next).width > c.width * 0.94) { out.push(line); line = w; } else line = next; } return line ? [...out, line] : out; };
      const put = (all: string[], y: number) => all.forEach((l, i) => { x.strokeText(l, c.width / 2, y + i * size * 1.12, c.width * 0.96); x.fillText(l, c.width / 2, y + i * size * 1.12, c.width * 0.96); });
      const bottom = lines(String(v.bottom));
      put(lines(String(v.top)), size * 1.1); put(bottom, c.height - size * 0.35 - (bottom.length - 1) * size * 1.12);
    },
    note: "Use your own photos or pictures you may use, and don't make fun of a private person.",
  },
  "add-logo-to-image": {
    suffix: "-logo",
    options: [{ key: "logo", label: "Your logo", type: "image", default: null }, { key: "position", label: "Position", type: "select", choices: [["bottom-right", "Bottom right"], ["bottom-left", "Bottom left"], ["top-right", "Top right"], ["top-left", "Top left"], ["center", "Centre"], ["tile", "Tiled"]], default: "bottom-right" }, { key: "size", label: "Logo width", type: "range", min: 3, max: 100, default: 20, unit: "%" }, { key: "margin", label: "Space from the edge", type: "range", min: 0, max: 20, default: 3, unit: "%" }, { key: "opacity", label: "Opacity", type: "range", min: 5, max: 100, default: 90, unit: "%" }],
    canvas: (c, v) => {
      const logo = (v.logo as Pic | null)?.bitmap;
      if (!logo) throw new Error("Choose your logo.");
      const x = c.getContext("2d")!, w = (c.width * Number(v.size)) / 100, h = (w * logo.height) / logo.width, m = (c.width * Number(v.margin)) / 100, at = String(v.position);
      x.globalAlpha = Number(v.opacity) / 100; x.imageSmoothingQuality = "high";
      if (at === "tile") { for (let b = m; b < c.height; b += h * 1.6 + m) for (let a = m; a < c.width; a += w * 1.4 + m) x.drawImage(logo, a, b, w, h); return; }
      x.drawImage(logo, at === "center" ? (c.width - w) / 2 : at.endsWith("left") ? m : c.width - w - m, at === "center" ? (c.height - h) / 2 : at.startsWith("top") ? m : c.height - h - m, w, h);
    },
    note: "A PNG logo with a transparent background works best.",
  },
  "split-image-grid": {
    suffix: "-grid",
    options: [{ key: "cols", label: "Columns", type: "range", min: 1, max: 10, default: 3 }, { key: "rows", label: "Rows", type: "range", min: 1, max: 10, default: 3 }],
    files: async (img, v, name, enc) => {
      const tiles = X.gridTiles(img.width, img.height, Number(v.cols), Number(v.rows));
      const out: { name: string; blob: Blob }[] = [];
      for (const t of tiles) out.push({ name: `${baseName(name)}-r${t.row}-c${t.col}`, blob: await enc(X.crop(img, t.x, t.y, t.width, t.height)) });
      return out;
    },
    note: "Tiles are numbered by row and column (r1-c1 is top left). For an Instagram grid, post the last tile first.",
  },
  "favicon-generator": {
    suffix: "-favicon", transparent: true,
    options: [{ key: "padding", label: "Padding", type: "range", min: 0, max: 30, default: 0, unit: "%" }, { key: "radius", label: "Rounded corners", type: "range", min: 0, max: 50, default: 0, unit: "%" }],
    files: async (img, v, _name, enc) => {
      const side = Math.max(img.width, img.height);
      let sq = X.pad(img, { ...X.squarePadding(img.width, img.height), color: "#00000000" });
      const p = Math.round((side * Number(v.padding)) / 100);
      if (p) sq = X.pad(sq, { top: p, right: p, bottom: p, left: p, color: "#00000000" });
      if (Number(v.radius)) sq = X.roundCorners(sq, (sq.width * Number(v.radius)) / 100);
      const sizes = [16, 32, 48, 180, 192, 512];
      const pngs: Record<number, Blob> = {};
      for (const s of sizes) pngs[s] = await enc(scaleImg(sq, s), "image/png");
      const ico = X.encodeIco(await Promise.all([16, 32, 48].map(async (s) => ({ size: s, bytes: new Uint8Array(await pngs[s]!.arrayBuffer()) }))));
      const manifest = JSON.stringify({ icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }] }, null, 2);
      const html = '<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n';
      return [
        { name: "favicon.ico", blob: new Blob([ico as BlobPart], { type: "image/x-icon" }) },
        { name: "favicon-16.png", blob: pngs[16]! }, { name: "favicon-32.png", blob: pngs[32]! },
        { name: "apple-touch-icon.png", blob: pngs[180]! }, { name: "icon-192.png", blob: pngs[192]! }, { name: "icon-512.png", blob: pngs[512]! },
        { name: "site.webmanifest", blob: new Blob([manifest], { type: "application/manifest+json" }) },
        { name: "add-to-head.html", blob: new Blob([html], { type: "text/html" }) },
      ];
    },
    note: "Makes favicon.ico (16, 32 and 48 px), PNG icons for phones and the HTML to paste into your page. Square images with simple shapes work best.",
  },
};

/** Resamples to a square of `size` via canvas (high quality, stepped). */
function scaleImg(i: X.Img, size: number): X.Img {
  let src = toCanvas(i);
  while (src.width / 2 >= size) { const c = document.createElement("canvas"); c.width = Math.round(src.width / 2); c.height = Math.round(src.height / 2); const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, c.width, c.height); src = c; }
  const c = document.createElement("canvas"); c.width = c.height = size;
  const x = c.getContext("2d")!; x.imageSmoothingQuality = "high"; x.drawImage(src, 0, 0, size, size);
  return fromCanvas(c);
}

function toCanvas(i: X.Img): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = i.width; c.height = i.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(i.data), i.width, i.height), 0, 0);
  return c;
}
const fromCanvas = (c: HTMLCanvasElement): X.Img => { const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height); return { data: d.data, width: c.width, height: c.height }; };

function applyTo(c: HTMLCanvasElement, e: Effect, v: V, scale: number): HTMLCanvasElement {
  if (e.canvas) { e.canvas(c, v, scale); return c; }
  if (e.pixels) return toCanvas(e.pixels(fromCanvas(c), v, scale));
  return c;
}

const initial = (e: Effect): V => Object.fromEntries(e.options.map((o) => [o.key, o.default]));

/** One page for every image effect: options, live preview of the first image, batch apply, download. */
export default function ImageEffect({ effect: id }: { effect: string }) {
  const e = EFFECTS[id];
  if (!e) throw new Error(`Unknown effect ${id}`);
  const formats = useSupportedOutputs();
  const [v, setV] = useState<V>(() => initial(e));
  const [out, setOut] = useState({ ...defaultOutput(e.transparent ? "image/png" : "image/jpeg", 0.92), same: !e.transparent });
  const batch = useBatch([id, v, out]);
  const preview = useRef<HTMLDivElement>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const first = batch.readable[0]?.loaded;
  // Start while the first usable image is being prepared. Waiting for the
  // passive timer can start a worker request as the user leaves the editor.
  const hasImage = Boolean(first);
  useEffect(() => {
    if (hasImage) requestOfflineStartup();
  }, [hasImage]);
  // Reserve space from the header as soon as Apply is enabled. Decoding and
  // painting the preview must not move the button during a press.
  const previewRatio = first?.info && first.info.displayHeight && id !== "square-image"
    ? first.info.displayWidth / first.info.displayHeight : 1;
  const set = (k: string, x: V[string]) => setV((p) => ({ ...p, [k]: x }));
  const vKey = useMemo(() => JSON.stringify(v), [v]);

  useEffect(() => {
    if (!first || e.files) return;
    let live = true;
    const t = setTimeout(() => void decodeImage(first).then((d) => {
      if (!live) return d.close();
      try {
        const r = render(d, { resize: { mode: "fit", width: 480, height: 480 } });
        const c = applyTo(r.canvas, e, v, r.canvas.width / d.width);
        c.setAttribute("role", "img");
        c.setAttribute("aria-label", `Preview of ${first.file.name} with the effect applied`);
        c.className = "absolute inset-0 m-auto max-h-full max-w-full rounded-lg border bg-[repeating-conic-gradient(#8882_0_25%,transparent_0_50%)] bg-[length:12px_12px]";
        preview.current?.replaceChildren(c);
        setPreviewError(null);
      } catch (err) { setPreviewError((err as Error).message); }
      finally { d.close(); }
    }, (err: Error) => live && setPreviewError(err.message)), 120);
    return () => { live = false; clearTimeout(t); };
  }, [first, vKey, e]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = async (f: LoadedFile): Promise<BatchResult> => {
    const format: OutputFormat = out.same ? sameFormat(f.kind, formats) : out.format;
    const dpi = out.keepDpi ? f.info?.dpi?.x ?? null : null;
    if (format === "image/png" && f.kind === "png" && ["invert-image", "square-image", "split-image-grid"].includes(id)) {
      const { readStraightPng, writeStraightPng } = await import("../engine/straight-png");
      const source = await readStraightPng(f.bytes, id === "square-image");
      if (source && e.pixels) {
        const image = e.pixels(source, v, 1);
        return { blob: await writeStraightPng(image, dpi), width: image.width, height: image.height, name: outputName(f.file.name, "png", e.suffix) };
      }
      if (source && e.files) {
        const tiles = await e.files(source, v, f.file.name, img => writeStraightPng(img, dpi));
        const files = tiles.map(tile => ({ ...tile, name: tile.name + ".png" }));
        return { blob: await makeZip(files), name: baseName(f.file.name) + e.suffix + ".zip", note: files.length + " files in a ZIP." };
      }
    }
    const d = await decodeImage(f);
    let c: HTMLCanvasElement;
    try { c = render(d).canvas; } finally { d.close(); }
    const flatten = (canvas: HTMLCanvasElement, fmt: OutputFormat) => {
      if (fmt !== "image/jpeg" && fmt !== "image/bmp") return canvas;
      const b = document.createElement("canvas"); b.width = canvas.width; b.height = canvas.height;
      const x = b.getContext("2d")!; x.fillStyle = out.background; x.fillRect(0, 0, b.width, b.height); x.drawImage(canvas, 0, 0);
      return b;
    };
    if (e.files) {
      const fmt = e.transparent ? "image/png" : format;
      const files = await e.files(fromCanvas(c), v, f.file.name, async (img, forced) => { const ff = forced ?? fmt; return encode(flatten(toCanvas(img), ff), ff, { quality: out.quality, dpi }); });
      const named = files.map((x) => ({ ...x, name: /\.[a-z]+$/i.test(x.name) ? x.name : `${x.name}.${OUTPUT_EXT[fmt]}` }));
      return { blob: await makeZip(named), name: `${baseName(f.file.name)}${e.suffix}.zip`, note: `${named.length} files in a ZIP.` };
    }
    const result = flatten(applyTo(c, e, v, 1), format);
    const blob = await encode(result, format, { quality: out.quality, dpi });
    return { blob, width: result.width, height: result.height, name: outputName(f.file.name, OUTPUT_EXT[format], e.suffix) };
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Choose images" onFiles={batch.add} disabled={batch.running} />
      {batch.notice && <p role="alert" className="text-sm font-medium text-destructive">{batch.notice}</p>}
      <section aria-labelledby="effect-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="effect-options" className="font-semibold">Options</h2>
        {e.options.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {e.options.map((o) => o.type === "check" ? (
              <label key={o.key} className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" className="accent-[var(--primary)]" checked={!!v[o.key]} onChange={(ev) => set(o.key, ev.target.checked)} />{o.label}</label>
            ) : (
              <Field key={o.key} label={o.type === "range" ? `${o.label}: ${v[o.key]}${o.unit ?? ""}` : o.label}>
                {(p) => o.type === "range" ? <input {...p} type="range" min={o.min} max={o.max} step={o.step ?? 1} value={Number(v[o.key])} onChange={(ev) => set(o.key, Number(ev.target.value))} className="w-full accent-[var(--primary)]" />
                  : o.type === "color" ? <input {...p} type="color" value={String(v[o.key])} onChange={(ev) => set(o.key, ev.target.value)} className="h-10 w-full cursor-pointer rounded-lg border bg-background p-1" />
                  : o.type === "select" ? <select {...p} className={inputClass} value={String(v[o.key])} onChange={(ev) => set(o.key, ev.target.value)}>{o.choices.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                  : o.type === "image" ? <input {...p} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className={inputClass} onChange={(ev) => { const f = ev.target.files?.[0]; if (!f) return set(o.key, null); void loadFile(f).then(decodeImage).then(async (d) => { const r = render(d, { resize: { mode: "fit", width: 2000, height: 2000 } }); d.close(); set(o.key, { name: `${f.name} ${f.lastModified}`, bitmap: await createImageBitmap(r.canvas) }); }).catch((err: Error) => { set(o.key, null); setPreviewError(err.message); }); }} />
                  : <input {...p} type="text" className={inputClass} value={String(v[o.key])} onChange={(ev) => set(o.key, ev.target.value)} />}
              </Field>
            ))}
          </div>
        ) : <p className="text-sm text-muted-foreground">No options: the effect is applied as it is.</p>}
        {e.note && <p className="text-sm text-muted-foreground">{e.note}</p>}
        {first && !e.files && (
          <figure key={batch.readable[0]?.id} className="space-y-1">
            <div ref={preview} className="relative mx-auto max-h-72 min-h-24 w-full max-w-[480px]" style={{ aspectRatio: previewRatio }} />
            <figcaption className="break-words text-xs text-muted-foreground">{previewError ?? `Preview of ${first.file.name} (reduced size).`}</figcaption>
          </figure>
        )}
        {!e.files && (
          <>
            <h2 className="pt-2 font-semibold">Output</h2>
            <OutputOptions value={out} onChange={(x) => setOut({ ...x, same: x.same ?? false })} formats={formats} allowSame={!e.transparent} sameAsInput="Same as original (HEIC becomes JPG)" />
          </>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!batch.readable.length || batch.running} onClick={() => void batch.run(apply)}>
            {batch.running ? "Working…" : `Apply${batch.readable.length > 1 ? ` to ${batch.readable.length} images` : ""}`}
          </Button>
          {batch.items.length > 0 && !batch.running && <Button variant="ghost" onClick={batch.clear}>Clear all</Button>}

        </div>
        <BatchStatus items={batch.items} running={batch.running} />
      </section>
      <BatchList actions={<DownloadAll results={batch.results} zipName={`images${e.suffix}.zip`} />} items={batch.items} onRemove={batch.remove} onRestart={batch.clear} running={batch.running} describe={describeImage} />
    </div>
  );
}
