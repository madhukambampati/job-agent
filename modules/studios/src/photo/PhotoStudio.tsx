import { beginToolOperation } from "@platform/core";
import { useToolText } from "@platform/ui";
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Button, downloadFile, inputClass, SendTo } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { AssetPanel } from "../assets/AssetPanel";
import { addAsset, type Asset } from "../assets/library";
import { baseName, canvas, canvasBlob, ctx2d, flatten, importImage, pixelsFromDataUrl, toImageData, type ExportFormat } from "../browser";
import * as px from "./engine";
import { BLENDS, hasEffects, newLayer, placeCentred, renderLayer, transformDoc, type Blend, type Layer, type PhotoDoc } from "./layers";
import { drawPhotoText, PhotoCrop, PhotoTextEditor } from "./TextEditor";
import { studioErrorNote, studioNote, useStudioStatus, type StudioNote } from "../locale";
import { LocaleNumberField } from "@platform/ui/locale-number";
import { parseCanonicalNumber } from "@platform/i18n/numbers";

/** Photos are edited at up to this many pixels on the longest side, to keep every change fast. */
export const PHOTO_MAX_SIDE = 2500;
const HISTORY = 15;

type Tool = "rect" | "wand" | "brush" | "eraser" | "mask-hide" | "mask-reveal" | "soften";
const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: "rect", label: "Rectangle select", hint: "Drag to select an area." },
  { id: "wand", label: "Magic wand", hint: "Click a colour to select similar pixels." },
  { id: "brush", label: "Brush", hint: "Paint on the selected layer." },
  { id: "eraser", label: "Eraser", hint: "Erase the selected layer to transparency." },
  { id: "mask-hide", label: "Mask: hide", hint: "Paint to hide parts of the layer (reversible)." },
  { id: "mask-reveal", label: "Mask: reveal", hint: "Paint to bring hidden parts back." },
  { id: "soften", label: "Soften brush", hint: "Smooths skin, blemishes or noise where you paint." },
];

function Slider({ label, value, min, max, step = 1, onChange, onDone, suffix = "" }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; onDone?: () => void; suffix?: string }) {
  const tx = useToolText();
  return (
    <label className="block text-xs">
      <span className="flex justify-between font-medium"><span>{tx(label)}</span><span dir="ltr">{tx("{value}", { value })}{suffix}</span></span>
      <input type="range" className="w-full accent-[var(--primary)]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} onPointerUp={onDone} onKeyUp={onDone} onBlur={onDone} />
    </label>
  );
}

export default function PhotoStudio() {
  const tx = useToolText();
  const [hist, setHist] = useState<{ past: PhotoDoc[]; present: PhotoDoc | null; future: PhotoDoc[] }>({ past: [], present: null, future: [] });
  const [active, setActive] = useState<string>("");
  const [tool, setTool] = useState<Tool>("rect");
  const [sel, setSel] = useState<px.Mask | null>(null);
  const [tolerance, setTolerance] = useState(20);
  const [contiguous, setContiguous] = useState(true);
  const [brush, setBrush] = useState(24);
  const [hardness, setHardness] = useState(0.7);
  const [colour, setColour] = useState("#e11d48");
  const [msg, setMsg] = useStudioStatus();
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<ExportFormat>("png");
  const [resizeW, setResizeW] = useState("");
  const [compare, setCompare] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [original, setOriginal] = useState<px.Pixels | null>(null);
  const [originalFile, setOriginalFile] = useState<File | null>(null);
  const [animated, setAnimated] = useState(false);
  const [exported, setExported] = useState<File | null>(null);
  const view = useRef<HTMLCanvasElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const stroke = useRef<{ doc: PhotoDoc; layer: Layer; last: [number, number]; soft?: px.Pixels; mask?: px.Mask } | null>(null);
  const rectDrag = useRef<{ x: number; y: number } | null>(null);
  const [rectBox, showRectBox] = useState<px.Rect | null>(null);
  // The last move may not have rendered yet when the pointer is released, so the latest value is kept in a ref.
  const latestRect = useRef<px.Rect | null>(null);
  const setRectBox = (r: px.Rect | null) => { latestRect.current = r; showRectBox(r); };

  const doc = hist.present;
  const layer = doc?.layers.find((l) => l.id === active) ?? doc?.layers[doc.layers.length - 1];

  const commit = (next: PhotoDoc, note: string | StudioNote = "") => {
    setHist((h) => ({ past: h.present ? [...h.past, h.present].slice(-HISTORY) : h.past, present: next, future: [] }));
    setMsg(note);
  };
  const replace = (next: PhotoDoc) => setHist((h) => ({ ...h, present: next }));
  const undo = () => setHist((h) => (h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: h.present ? [h.present, ...h.future] : h.future } : h));
  const redo = () => setHist((h) => (h.future.length ? { past: h.present ? [...h.past, h.present] : h.past, present: h.future[0], future: h.future.slice(1) } : h));
  /** Where a run of slider changes started, so the whole run becomes one undo step. */
  const sliderStart = useRef<PhotoDoc | null>(null);
  const updateLayer = (fn: (l: Layer) => Layer, record = true) => {
    if (!doc || !layer) return;
    const next = { ...doc, layers: doc.layers.map((l) => (l.id === layer.id ? fn(l) : l)) };
    if (record) commit(next);
    else { sliderStart.current ??= doc; replace(next); }
  };
  const sliderDone = () => {
    const s = sliderStart.current;
    sliderStart.current = null;
    if (s) setHist((h) => (h.present === s ? h : { past: [...h.past, s].slice(-HISTORY), present: h.present, future: [] }));
  };

  // Rendered layers are cached per layer object, so changing one layer doesn't redo the others.
  const cache = useRef(new WeakMap<Layer, px.Pixels>());
  const rendered = useMemo(() => doc?.layers.map((l) => {
    let r = cache.current.get(l);
    if (!r) { r = renderLayer(l); cache.current.set(l, r); }
    return r;
  }) ?? [], [doc]);

  useEffect(() => {
    const c = view.current;
    if (!c || !doc) return;
    c.width = doc.width; c.height = doc.height;
    const x = ctx2d(c);
    x.clearRect(0, 0, c.width, c.height);
    const tmp = canvas(doc.width, doc.height), tx = ctx2d(tmp);
    if (compare && original) {
      const before = canvas(original.width, original.height); ctx2d(before).putImageData(toImageData(original), 0, 0);
      const scale = Math.min(doc.width / original.width, doc.height / original.height);
      x.drawImage(before, 0, 0, original.width * scale, original.height * scale);
      return;
    }
    doc.layers.forEach((l, i) => {
      if (!l.visible) return;
      tx.putImageData(toImageData(compare ? l.pixels : rendered[i]), 0, 0);
      x.globalAlpha = l.opacity;
      x.globalCompositeOperation = compare ? "source-over" : l.blend;
      x.drawImage(tmp, 0, 0);
    });
    x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
  }, [doc, rendered, compare, original]);

  useEffect(() => {
    const c = overlay.current;
    if (!c || !doc) return;
    c.width = doc.width; c.height = doc.height;
    const x = ctx2d(c);
    x.clearRect(0, 0, c.width, c.height);
    if (sel) {
      const o = x.createImageData(doc.width, doc.height);
      for (let i = 0; i < sel.data.length; i++) if (sel.data[i]) { o.data[i * 4] = 37; o.data[i * 4 + 1] = 99; o.data[i * 4 + 2] = 235; o.data[i * 4 + 3] = sel.data[i] * 0.35; }
      x.putImageData(o, 0, 0);
    }
    if (rectBox) { x.strokeStyle = "#2563eb"; x.lineWidth = Math.max(1, doc.width / 600); x.setLineDash([8, 6]); x.strokeRect(rectBox.x, rectBox.y, rectBox.w, rectBox.h); }
  }, [sel, rectBox, doc]);

  const open = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setBusy(true);
    try {
      const im = await importImage(f, PHOTO_MAX_SIDE);
      const l = newLayer(baseName(f.name), im.pixels);
      setHist({ past: [], present: { width: im.width, height: im.height, layers: [l] }, future: [] });
      setActive(l.id); setSel(null);
      setOriginal(im.pixels); setOriginalFile(f); setCompare(false); setCropOpen(false);
      setAnimated(im.animated ?? false);
      setExported(null);
      setMsg(im.reduced ? "Opened at {width} × {height} pixels (reduced to {limit} px on the longest side for editing)." : "Opened {name}, {width} × {height} pixels.", im.reduced ? { width: im.width, height: im.height, limit: PHOTO_MAX_SIDE } : { name: f.name, width: im.width, height: im.height });
    } catch (e) { setMsg(e instanceof Error ? e.message : "That image couldn't be opened."); }
    setBusy(false);
  };

  const addImageLayer = async (a: Asset) => {
    if (!doc) {
      const p = await pixelsFromDataUrl(a.dataUrl);
      const fit = px.fitSize(p.width, p.height, PHOTO_MAX_SIDE, PHOTO_MAX_SIDE);
      const pixels = fit.width === p.width ? p : px.resize(p, fit.width, fit.height);
      const l = newLayer(baseName(a.name), pixels);
      setHist({ past: [], present: { width: pixels.width, height: pixels.height, layers: [l] }, future: [] });
      setActive(l.id);
      setOriginal(pixels); setOriginalFile(null); setCompare(false); setCropOpen(false);
      setAnimated(false);
      setExported(null);
      return;
    }
    const l = newLayer(baseName(a.name), placeCentred(await pixelsFromDataUrl(a.dataUrl), doc.width, doc.height));
    commit({ ...doc, layers: [...doc.layers, l] }, studioNote("Added {name} as a new layer.", { name: a.name }));
    setActive(l.id);
  };

  const toDocXY = (e: RPointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * doc!.width, ((e.clientY - r.top) / r.height) * doc!.height] as [number, number];
  };

  const dab = (x: number, y: number) => {
    const s = stroke.current;
    if (!s) return;
    const pts = px.strokePoints(s.last[0], s.last[1], x, y, Math.max(1, brush / 4));
    s.last = [x, y];
    const L = s.layer;
    if (tool === "brush" || tool === "eraser") {
      const rgb = px.parseHex(colour) ?? [0, 0, 0];
      for (const [cx, cy] of pts) {
        if (tool === "brush") px.dabPaint(L.pixels, cx, cy, brush / 2, [rgb[0], rgb[1], rgb[2], 255], hardness);
        else {
          const m = px.emptyMask(L.pixels.width, L.pixels.height);
          px.dabMask(m, cx, cy, brush / 2, 255, hardness);
          const er = px.eraseMasked(L.pixels, m);
          L.pixels.data.set(er.data);
        }
      }
    } else if (tool === "mask-hide" || tool === "mask-reveal") {
      L.mask ??= px.emptyMask(L.pixels.width, L.pixels.height, 255);
      for (const [cx, cy] of pts) px.dabMask(L.mask, cx, cy, brush / 2, tool === "mask-hide" ? 0 : 255, hardness);
    } else if (tool === "soften" && s.soft && s.mask) {
      for (const [cx, cy] of pts) px.dabMask(s.mask, cx, cy, brush / 2, 255, hardness);
      L.pixels.data.set(px.applyMasked(s.doc.layers.find((l) => l.id === L.id)!.pixels, s.soft, s.mask).data);
    }
    // A fresh object so the render cache and React see the change.
    const fresh = { ...L, pixels: { ...L.pixels }, mask: L.mask ? { ...L.mask } : undefined, text: tool === "mask-hide" || tool === "mask-reveal" ? L.text : undefined };
    s.layer = fresh;
    replace({ ...s.doc, layers: s.doc.layers.map((l) => (l.id === L.id ? fresh : l)) });
  };

  const onDown = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!doc || !layer || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const [x, y] = toDocXY(e);
    if (tool === "wand") {
      const m = px.selectByColour(rendered[doc.layers.indexOf(layer)], x, y, tolerance, contiguous);
      setSel(px.maskCoverage(m) > 0 ? m : null);
      setMsg("Selected {percent}% of the picture.", { percent: Math.round(px.maskCoverage(m) * 100) });
      return;
    }
    if (tool === "rect") { rectDrag.current = { x, y }; setRectBox({ x, y, w: 0, h: 0 }); return; }
    const copy: Layer = { ...layer, pixels: px.clone(layer.pixels), mask: layer.mask ? { ...layer.mask, data: new Uint8Array(layer.mask.data) } : undefined };
    stroke.current = { doc, layer: copy, last: [x, y], soft: tool === "soften" ? px.blur(layer.pixels, Math.max(2, brush / 6)) : undefined, mask: tool === "soften" ? px.emptyMask(doc.width, doc.height) : undefined };
    dab(x + 0.01, y);
  };
  const onMove = (e: RPointerEvent<HTMLCanvasElement>) => {
    if (!doc) return;
    const [x, y] = toDocXY(e);
    if (rectDrag.current) { const s = rectDrag.current; setRectBox({ x: Math.min(s.x, x), y: Math.min(s.y, y), w: Math.abs(x - s.x), h: Math.abs(y - s.y) }); return; }
    if (stroke.current) dab(x, y);
  };
  const onUp = () => {
    if (rectDrag.current && doc) {
      rectDrag.current = null;
      const box = latestRect.current;
      if (box && box.w >= 2 && box.h >= 2) setSel(px.rectMask(doc.width, doc.height, box));
      setRectBox(null);
    }
    const s = stroke.current;
    if (s) {
      stroke.current = null;
      setHist((h) => ({ past: [...h.past, s.doc].slice(-HISTORY), present: h.present, future: [] }));
    }
  };

  /** Runs a pixel operation on the active layer, limited to the selection when there is one. */
  const onLayer = (label: string, op: (p: px.Pixels) => px.Pixels) => {
    if (!layer) return;
    try {
      updateLayer((l) => {
        const out = op(l.pixels);
        return { ...l, pixels: sel ? px.applyMasked(l.pixels, out, sel) : out, text: undefined };
      });
      setMsg(`${label}${sel ? " (selection only)" : ""}.`);
    } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };

  const geometry = (label: string | StudioNote, fn: (p: px.Pixels) => px.Pixels) => {
    if (!doc) return;
    try { commit(transformDoc(doc, fn), label); setSel(null); } catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };

  const removeBackground = () => {
    if (!doc || !layer) return;
    const r = px.backgroundMask(rendered[doc.layers.indexOf(layer)], tolerance);
    const cover = px.maskCoverage(r.mask);
    if (cover < 0.02 || r.uniformity < 0.4) { setMsg("No plain background was found around the edges. This tool only works on photos taken against a plain, even backdrop; try the magic wand or the eraser instead."); return; }
    const m = px.featherMask(r.mask, 1.5);
    updateLayer((l) => ({ ...l, pixels: px.eraseMasked(l.pixels, m), text: undefined }));
    setMsg("Removed a plain background covering {percent}% of the picture. Check the edges and use the eraser or \"Mask: reveal\" to fix them.", { percent: Math.round(cover * 100) });
  };

  const addFillBelow = (hex: string) => {
    if (!doc) return;
    const rgb = px.parseHex(hex) ?? [255, 255, 255];
    const l = newLayer(tx("Background {colour}", { colour: hex }), px.blank(doc.width, doc.height, [rgb[0], rgb[1], rgb[2], 255]));
    commit({ ...doc, layers: [l, ...doc.layers] }, "Added a colour background layer at the bottom.");
  };

  const flattenTo = (): HTMLCanvasElement => {
    const c = canvas(doc!.width, doc!.height);
    const x = ctx2d(c);
    const tmp = canvas(doc!.width, doc!.height), tx = ctx2d(tmp);
    doc!.layers.forEach((l, i) => {
      if (!l.visible) return;
      tx.putImageData(toImageData(rendered[i]), 0, 0);
      x.globalAlpha = l.opacity; x.globalCompositeOperation = l.blend;
      x.drawImage(tmp, 0, 0);
    });
    return c;
  };

  const exportImage = async () => {
    if (!doc) return;
    const operation = beginToolOperation();
    setBusy(true);
    try {
      let c = flattenTo();
      if (format === "jpeg") c = flatten(c, "#ffffff");
      const blob = await canvasBlob(c, format, 0.92);
      const name = `${baseName(doc.layers[0].name)}-edited.${format === "jpeg" ? "jpg" : format}`;
      downloadFile(name, blob, blob.type, operation.download);
      if (blob.size) operation.success();
      setExported(new File([blob], name, { type: blob.type }));
      setMsg(format === "jpeg" ? "Saved {name}, {width} × {height} pixels, {size} KB. JPG has no transparency, so transparent areas are white." : "Saved {name}, {width} × {height} pixels, {size} KB.", { name, width: doc.width, height: doc.height, size: Math.max(1, Math.round(blob.size / 1024)) });
    } catch (e) { operation.failure(); setMsg(studioErrorNote(e, "Saving failed.")); }
    setBusy(false);
  };

  if (!doc || !layer) {
    return (
      <div className="space-y-4">
        <p className="rounded-xl border border-amber-500/50 bg-amber-50 p-3 text-sm text-amber-950">{tx("Don't use this to change passport, visa or other official identity photos. Authorities reject altered photos; use the Passport Photo Maker, which only crops and resizes.")}</p>
        <FilePicker multiple={false} label={busy ? tx("Opening…") : tx("Open a photo")} hint={tx("JPG, PNG, WebP, AVIF, HEIC, TIFF, BMP or GIF. Edited on this device; nothing is uploaded.")} onFiles={open} disabled={busy} />
        <p role="note" className="text-xs text-muted-foreground">{tx("Animated inputs are edited as a still image; animation is not preserved.")}</p>
        <details className="rounded-xl border p-3"><summary className="cursor-pointer text-sm font-semibold">{tx("Or start from the shared asset library")}</summary><AssetPanel onPick={(a) => void addImageLayer(a)} pickLabel="Open" /></details>
        <p role="status" className="text-sm">{msg}</p>
      </div>
    );
  }

  const idx = doc.layers.indexOf(layer);
  const tb = "!px-2 !py-1 text-xs";

  return (
    <div className="space-y-3">
      <p className="text-xs">{tx("Not for passport, visa or ID photos: authorities reject altered photos.")}</p>
      {animated && <p role="note" className="rounded-lg border border-warning/60 p-3 text-sm">{tx("Animated inputs are edited as a still image; animation is not preserved.")}</p>}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3" aria-label={tx("Quick photo edit")}>
        <span className="me-auto text-sm font-semibold">{advanced ? tx("Advanced editing") : tx("Quick edit")}</span>
        <Button aria-expanded={cropOpen} onClick={() => { setCropOpen(v => !v); setCompare(false); }}>{tx("Crop")}</Button>
        <Button onClick={() => {
          const text = { text: tx("Your text"), font: "sans-serif" as const, size: Math.max(12, Math.min(160, Math.round(doc.width / 12))), color: "#ffffff", outline: "#0f2040", outlineWidth: 1, x: Math.round(doc.width * 0.05), y: Math.round(doc.height * 0.1) };
          const l = { ...newLayer(tx("Text: {text}", { text: text.text }), drawPhotoText(text, doc.width, doc.height).pixels), text };
          commit({ ...doc, layers: [...doc.layers, l] }, "Added an editable text layer."); setActive(l.id); setCompare(false);
        }}>{tx("Add Text")}</Button>
        <Button variant="primary" disabled={busy} onClick={() => void exportImage()}>{tx("Download photo")}</Button>
        <Button aria-pressed={advanced} onClick={() => { setAdvanced(v => !v); setTool("rect"); }}>{advanced ? tx("Switch to Quick Edit") : tx("Advanced editing")}</Button>
      </div>
      {cropOpen && <PhotoCrop key={`${doc.width}-${doc.height}`} width={doc.width} height={doc.height} onApply={r => { geometry(studioNote("Cropped to {width} × {height}.", { width: r.w, height: r.h }), p => px.crop(p, r)); setCropOpen(false); setCompare(false); }} />}
      {layer.text && <PhotoTextEditor key={`${layer.id}-${hist.past.length}-${hist.future.length}`} value={layer.text} width={doc.width} height={doc.height} onApply={text => { const r = drawPhotoText(text, doc.width, doc.height); updateLayer(l => ({ ...l, pixels: r.pixels, text, name: tx("Text: {text}", { text: text.text.slice(0, 30) }) })); setCompare(false); setMsg(r.overflow ? "Text extends beyond the photo. Reduce the size, add a line break or move it before downloading." : "Text updated."); }} />}
      <div role="toolbar" aria-label={tx("Photo tools")} className="flex flex-wrap gap-1 rounded-xl border p-2">
        {advanced && TOOLS.map((t) => <Button key={t.id} className={tb} variant={tool === t.id ? "primary" : "secondary"} aria-pressed={tool === t.id} title={tx(t.hint)} onClick={() => setTool(t.id)}>{tx(t.label)}</Button>)}
        <span className="mx-1 w-px bg-border" />
        <Button className={tb} disabled={!hist.past.length} onClick={undo}>{tx("Undo")}</Button>
        <Button className={tb} disabled={!hist.future.length} onClick={redo}>{tx("Redo")}</Button>
        <Button className={tb} aria-pressed={compare} onClick={() => setCompare((c) => !c)}>{compare ? tx("Show edits") : tx("Compare with original")}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{compare ? tx("Before editing, at the imported editing resolution. The original download is unchanged.") : advanced ? tx(TOOLS.find((t) => t.id === tool)?.hint ?? "") : tx("Crop, add text or adjust your photo, then download. Advanced editing includes layers, masks, brushes and retouching.")}</p>
      {advanced && <div className="flex flex-wrap gap-4 text-xs">
        {(tool === "wand") && <><div className="w-48"><Slider label={tx("Tolerance")} value={tolerance} min={0} max={100} onChange={setTolerance} suffix="%" /></div><label className="flex items-center gap-1"><input type="checkbox" checked={contiguous} onChange={(e) => setContiguous(e.target.checked)} /> {tx("Connected pixels only")}</label></>}
        {tool !== "rect" && tool !== "wand" && <><div className="w-48"><Slider label={tx("Brush size")} value={brush} min={2} max={300} onChange={setBrush} suffix=" px" /></div><div className="w-48"><Slider label={tx("Hardness")} value={Math.round(hardness * 100)} min={0} max={100} onChange={(v) => setHardness(v / 100)} suffix="%" /></div></>}
        <label className="flex items-center gap-1"><input type="color" value={colour} onChange={(e) => setColour(e.target.value)} className="h-7 w-10 rounded border" /> {tx("Brush colour")}</label>
      </div>}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div tabIndex={0} role="region" aria-label={tx("Photo canvas")} className="overflow-auto rounded-xl border bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] bg-[length:20px_20px] p-2" style={{ maxHeight: "75vh" }}>
          <div dir="ltr" className="relative mx-auto" style={{ maxWidth: "100%", width: doc.width, aspectRatio: `${doc.width} / ${doc.height}` }}>
            <canvas ref={view} aria-label={tx("Photo, {width} by {height} pixels", { width: doc.width, height: doc.height })} role="img" className="absolute inset-0 h-full w-full" />
            <canvas ref={overlay} data-testid="photo-canvas" aria-hidden="true" className="absolute inset-0 h-full w-full touch-none" style={{ cursor: "crosshair" }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} />
          </div>
        </div>

        <aside className="space-y-3">
          <section className="rounded-xl border p-3" aria-label={tx("Photo layers and opacity")}>
            <h3 className="mb-2 text-sm font-semibold">{tx("Layers")}</h3>
            <ul aria-label={tx("Photo layers")} className="space-y-1 text-xs">
              {[...doc.layers].reverse().map((l) => (
                <li key={l.id} className={`flex items-center gap-1 rounded border px-1 ${l.id === layer.id ? "border-primary bg-primary/10" : ""}`}>
                  <button type="button" className="flex-1 truncate py-1 text-start" aria-pressed={l.id === layer.id} onClick={() => setActive(l.id)}>{l.name}{hasEffects(l) ? tx(" · edited") : ""}</button>
                  <label className="flex min-h-11 min-w-11 items-center justify-center"><input type="checkbox" className="accent-[var(--primary)]" checked={l.visible} aria-label={tx("Show {name}", { name: l.name })} onChange={() => commit({ ...doc, layers: doc.layers.map((x) => (x.id === l.id ? { ...x, visible: !x.visible } : x)) })} /></label>
                </li>
              ))}
            </ul>
            {advanced && <div className="mt-2 flex flex-wrap gap-1">
              <Button className={tb} onClick={() => { const l = newLayer(tx("Drawing {number}", { number: doc.layers.length }), px.blank(doc.width, doc.height)); commit({ ...doc, layers: [...doc.layers, l] }); setActive(l.id); setTool("brush"); }}>{tx("New drawing layer")}</Button>
              <Button className={tb} onClick={() => { const l = { ...layer, id: `${layer.id}-copy-${Date.now()}`, name: tx("{name} copy", { name: layer.name }) }; commit({ ...doc, layers: [...doc.layers.slice(0, idx + 1), l, ...doc.layers.slice(idx + 1)] }); setActive(l.id); }}>{tx("Duplicate layer")}</Button>
              <Button className={tb} disabled={idx === doc.layers.length - 1} onClick={() => { const ls = [...doc.layers]; [ls[idx], ls[idx + 1]] = [ls[idx + 1], ls[idx]]; commit({ ...doc, layers: ls }); }}>{tx("Layer up")}</Button>
              <Button className={tb} disabled={idx === 0} onClick={() => { const ls = [...doc.layers]; [ls[idx], ls[idx - 1]] = [ls[idx - 1], ls[idx]]; commit({ ...doc, layers: ls }); }}>{tx("Layer down")}</Button>
              <Button className={tb} disabled={doc.layers.length < 2} onClick={() => { commit({ ...doc, layers: doc.layers.filter((l) => l.id !== layer.id) }); setActive(""); }}>{tx("Delete layer")}</Button>
            </div>}
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Slider label={tx("Opacity")} value={Math.round(layer.opacity * 100)} min={0} max={100} suffix="%" onChange={(v) => updateLayer((l) => ({ ...l, opacity: v / 100 }), false)} onDone={sliderDone} />
              {advanced && <label className="block text-xs"><span className="font-medium">{tx("Blend")}</span>
                <select aria-label={tx("Blend")} className={`${inputClass} !py-1`} value={layer.blend} onChange={(e) => updateLayer((l) => ({ ...l, blend: e.target.value as Blend }))}>{BLENDS.map((b) => <option key={b.id} value={b.id}>{tx(b.label)}</option>)}</select>
              </label>}
            </div>
            {layer.mask && <Button className={`${tb} mt-2`} onClick={() => updateLayer((l) => ({ ...l, mask: undefined }))}>{tx("Remove layer mask")}</Button>}
          </section>

          <section className="rounded-xl border p-3" aria-label={tx("Adjustments")}>
            <h3 className="mb-2 text-sm font-semibold">{tx("Adjust \"{name}\"", { name: layer.name })}</h3>
            <p className="mb-2 text-xs text-muted-foreground">{tx("Adjustments stay editable until you reset them; they apply to the whole layer.")}</p>
            {([["brightness", "Brightness", -100, 100], ["contrast", "Contrast", -100, 100], ["saturation", "Saturation", -100, 100], ["exposure", "Exposure (stops)", -2, 2], ["temperature", "Warmth", -100, 100], ["tint", "Tint", -100, 100], ["hue", "Hue", -180, 180]] as const).filter(([k]) => advanced || ["brightness", "contrast", "saturation"].includes(k)).map(([k, label, min, max]) => (
              <Slider key={k} label={tx(label)} min={min} max={max} step={k === "exposure" ? 0.1 : 1} value={layer.adj[k]} onChange={(v) => updateLayer((l) => ({ ...l, adj: { ...l.adj, [k]: v } }), false)} onDone={sliderDone} />
            ))}
            <label className="mt-2 block text-xs"><span className="font-medium">{tx("Filter")}</span>
              <select aria-label={tx("Filter")} className={`${inputClass} !py-1`} value={layer.filter} onChange={(e) => updateLayer((l) => ({ ...l, filter: e.target.value as px.FilterName }))}>{px.FILTERS.map((f) => <option key={f.id} value={f.id}>{tx(f.label)}</option>)}</select>
            </label>
            {layer.filter !== "none" && <Slider label={tx("Filter strength")} value={Math.round(layer.filterStrength * 100)} min={0} max={100} suffix="%" onChange={(v) => updateLayer((l) => ({ ...l, filterStrength: v / 100 }), false)} onDone={sliderDone} />}
            {advanced && <><Slider label={tx("Blur")} value={layer.blur} min={0} max={40} suffix=" px" onChange={(v) => updateLayer((l) => ({ ...l, blur: v }), false)} onDone={sliderDone} />
            <Slider label={tx("Sharpen")} value={layer.sharpen} min={0} max={3} step={0.1} onChange={(v) => updateLayer((l) => ({ ...l, sharpen: v }), false)} onDone={sliderDone} /></>}
            <div className="mt-2 flex flex-wrap gap-1">
              <Button className={tb} onClick={() => updateLayer((l) => ({ ...l, adj: { ...px.NO_ADJUSTMENTS }, filter: "none", filterStrength: 1, blur: 0, sharpen: 0 }))}>{tx("Reset adjustments")}</Button>
            </div>
          </section>
        </aside>
      </div>

      {advanced && <section className="grid gap-3 rounded-xl border p-3 md:grid-cols-2 lg:grid-cols-4" aria-label={tx("Edits")}>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">{tx("Selection")}</h3>
          <p className="text-xs text-muted-foreground">{sel ? tx("{percent}% selected. Edits below apply to the selection only.", { percent: Math.round(px.maskCoverage(sel) * 100) }) : tx("Nothing selected: edits apply to the whole layer.")}</p>
          <div className="flex flex-wrap gap-1">
            <Button className={tb} onClick={() => setSel(px.emptyMask(doc.width, doc.height, 255))}>{tx("Select all")}</Button>
            <Button className={tb} disabled={!sel} onClick={() => sel && setSel(px.invertMask(sel))}>{tx("Invert selection")}</Button>
            <Button className={tb} disabled={!sel} onClick={() => sel && setSel(px.featherMask(sel, Math.max(2, Math.round(doc.width / 300))))}>{tx("Soften selection edge")}</Button>
            <Button className={tb} disabled={!sel} onClick={() => setSel(null)}>{tx("Clear selection")}</Button>
          </div>
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">{tx("Retouch")}</h3>
          <div className="flex flex-wrap gap-1">
            <Button className={tb} onClick={() => onLayer("Blurred", (p) => px.blur(p, Math.max(4, Math.round(doc.width / 80))))}>{tx("Blur")}</Button>
            <Button className={tb} onClick={() => onLayer("Pixelated", (p) => px.pixelate(p, Math.max(8, Math.round(doc.width / 60))))}>{tx("Pixelate (hide faces or text)")}</Button>
            <Button className={tb} onClick={() => onLayer("Auto-enhanced", (p) => px.autoLevels(p))}>{tx("Auto enhance")}</Button>
            <Button className={tb} onClick={() => onLayer("Sharpened", (p) => px.sharpen(p, 0.8))}>{tx("Sharpen")}</Button>
            <Button className={tb} disabled={!sel} onClick={() => sel && updateLayer((l) => ({ ...l, pixels: px.eraseMasked(l.pixels, sel), text: undefined }))}>{tx("Delete selected pixels")}</Button>
            <Button className={tb} disabled={!sel} onClick={() => { const rgb = px.parseHex(colour) ?? [0, 0, 0]; onLayer("Filled", (p) => px.blank(p.width, p.height, [rgb[0], rgb[1], rgb[2], 255])); }}>{tx("Fill selection with brush colour")}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{tx("Pixelate and blur are not secure redaction for text you must hide: use \"Fill selection\" for that.")}</p>
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">{tx("Background")}</h3>
          <div className="flex flex-wrap gap-1">
            <Button className={tb} onClick={removeBackground}>{tx("Remove plain background")}</Button>
            <Button className={tb} onClick={() => addFillBelow("#ffffff")}>{tx("Add white background")}</Button>
            <Button className={tb} onClick={() => addFillBelow(colour)}>{tx("Add brush-colour background")}</Button>
          </div>
          <p className="text-xs text-muted-foreground">{tx("Removal finds an even backdrop from the photo's edges (uses the magic wand tolerance). It doesn't recognise people or objects. To replace the background with a picture, add it from the library below and move its layer down.")}</p>
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold">{tx("Size and orientation")}</h3>
          <div className="flex flex-wrap gap-1">
            <Button className={tb} disabled={!sel} onClick={() => {
              if (!sel) return;
              let x0 = doc.width, y0 = doc.height, x1 = -1, y1 = -1;
              for (let y = 0; y < doc.height; y++) for (let x = 0; x < doc.width; x++) if (sel.data[y * doc.width + x] > 127) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
              if (x1 >= x0) geometry(studioNote("Cropped to {width} × {height}.", { width: x1 - x0 + 1, height: y1 - y0 + 1 }), (p) => px.crop(p, { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }));
            }}>{tx("Crop to selection")}</Button>
            <Button className={tb} onClick={() => geometry("Rotated left.", (p) => px.rotate90(p, 3))}>{tx("Rotate left")}</Button>
            <Button className={tb} onClick={() => geometry("Rotated right.", (p) => px.rotate90(p, 1))}>{tx("Rotate right")}</Button>
            <Button className={tb} onClick={() => geometry("Flipped horizontally.", (p) => px.flip(p, "horizontal"))}>{tx("Flip horizontal")}</Button>
            <Button className={tb} onClick={() => geometry("Flipped vertically.", (p) => px.flip(p, "vertical"))}>{tx("Flip vertical")}</Button>
          </div>
          <form className="flex items-end gap-1" onSubmit={(e) => {
            e.preventDefault();
            const w = parseCanonicalNumber(resizeW);
            if (w === null || !Number.isInteger(w) || w < 1 || w > 8192) { setMsg("Enter a width from 1 to 8192 pixels."); return; }
            const h = Math.max(1, Math.round((doc.height * w) / doc.width));
            geometry(studioNote(w > doc.width ? "Resized to {width} × {height}. Enlarging makes the picture bigger and smoother but can't add real detail." : "Resized to {width} × {height}.", { width: w, height: h }), (p) => px.resize(p, w, h));
          }}>
            <LocaleNumberField label={tx("New width (px)")} value={resizeW} onChange={setResizeW} />
            <Button type="submit" className={tb}>{tx("Resize")}</Button>
          </form>
          <Button className={tb} onClick={() => {
            const w = Math.min(8192, doc.width * 2), h = Math.round((doc.height * w) / doc.width);
            geometry(studioNote("Upscaled to {width} × {height} with bicubic interpolation and light sharpening. This is not AI: it enlarges what is there and can't invent detail.", { width: w, height: h }), (p) => px.sharpen(px.resize(p, w, h), 0.5, 1.5, 3));
          }}>{tx("Upscale 2× (not AI)")}</Button>
        </div>
      </section>}

      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-semibold">{tx("Add an image layer from the shared asset library")}</summary>
        <AssetPanel onPick={(a) => void addImageLayer(a)} pickLabel="Add as layer" compact />
      </details>

      <section aria-label={tx("Save")} className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
        <label className="text-sm">{tx("Format")}<select aria-label={tx("Format")} className={inputClass} value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
            <option value="png">{tx("PNG (keeps transparency)")}</option><option value="jpeg">JPG</option><option value="webp">{tx("WebP (keeps transparency)")}</option>
          </select>
        </label>
        <Button variant="primary" disabled={busy} onClick={() => void exportImage()}>{tx("Download")}</Button>
        {originalFile && <Button onClick={() => downloadFile(originalFile.name, originalFile, originalFile.type)}>{tx("Download original")}</Button>}
        <Button disabled={busy} onClick={async () => {
          try { const c = flattenTo(); addAsset({ name: `${baseName(doc.layers[0].name)} edited.png`, dataUrl: c.toDataURL("image/png"), width: c.width, height: c.height }); setMsg("Added the edited picture to the asset library."); }
          catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
        }}>{tx("Add to asset library")}</Button>
        <Button onClick={() => { if (confirm(tx("Close this photo? Unsaved edits will be lost."))) { setHist({ past: [], present: null, future: [] }); setSel(null); setOriginal(null); setOriginalFile(null); setExported(null); setAnimated(false); setCompare(false); setCropOpen(false); setMsg(""); } }}>{tx("Close photo")}</Button>
      </section>
      {exported && <section aria-label={tx("Continue with exported photo")} className="rounded-xl border p-3"><p className="mb-2 break-words text-sm">{tx("Continue with your last exported photo: {name}", { name: exported.name })}</p><SendTo files={[exported]} from={tx("Photo Studio")} /></section>}
      <p role="status" className="text-sm">{msg}</p>
    </div>
  );
}
