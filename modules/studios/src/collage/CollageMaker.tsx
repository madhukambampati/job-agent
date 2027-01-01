import { beginToolOperation } from "@platform/core";
import { useEffect, useRef, useState } from "react";
import { Button, downloadFile, inputClass } from "@platform/ui";
import { AssetPanel, addFiles } from "../assets/AssetPanel";
import { addAsset, type Asset } from "../assets/library";
import { FilePicker } from "@platform/image-tools/ui";
import { canvas, canvasBlob, ctx2d, flatten, loadImageEl, type ExportFormat } from "../browser";
import { COLLAGE_SIZES, LAYOUTS, cellRects, coverSource, layoutById } from "./engine";

interface Slot { asset: Asset; focusX: number; focusY: number; zoom: number }

async function draw(c: HTMLCanvasElement, opts: { layout: string; w: number; h: number; gap: number; padding: number; radius: number; background: string; slots: (Slot | null)[]; selected: number; outline: boolean }) {
  c.width = opts.w; c.height = opts.h;
  const x = ctx2d(c);
  x.clearRect(0, 0, opts.w, opts.h);
  if (opts.background !== "transparent") { x.fillStyle = opts.background; x.fillRect(0, 0, opts.w, opts.h); }
  const rects = cellRects(layoutById(opts.layout)!, opts.w, opts.h, opts.gap, opts.padding);
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i], s = opts.slots[i];
    x.save();
    x.beginPath();
    x.roundRect(r.x, r.y, r.w, r.h, Math.min(opts.radius, r.w / 2, r.h / 2));
    x.clip();
    if (s) {
      const img = await loadImageEl(s.asset.dataUrl);
      const src = coverSource(img.naturalWidth, img.naturalHeight, r.w, r.h, s.focusX, s.focusY, s.zoom);
      x.imageSmoothingQuality = "high";
      x.drawImage(img, src.x, src.y, src.w, src.h, r.x, r.y, r.w, r.h);
    } else if (opts.outline) {
      x.fillStyle = "#e5e7eb"; x.fillRect(r.x, r.y, r.w, r.h);
      x.fillStyle = "#6b7280"; x.font = `${Math.max(14, Math.round(Math.min(r.w, r.h) / 8))}px system-ui, sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(`Photo ${i + 1}`, r.x + r.w / 2, r.y + r.h / 2);
    }
    x.restore();
    if (opts.outline && i === opts.selected) { x.strokeStyle = "#2563eb"; x.lineWidth = Math.max(3, opts.w / 300); x.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4); }
  }
  return rects;
}

export default function CollageMaker() {
  const [layout, setLayout] = useState("4-grid");
  const [sizeId, setSizeId] = useState<string>("square");
  const [gap, setGap] = useState(12);
  const [padding, setPadding] = useState(24);
  const [radius, setRadius] = useState(0);
  const [background, setBackground] = useState("#ffffff");
  const [transparentBg, setTransparentBg] = useState(false);
  const [slots, setSlots] = useState<(Slot | null)[]>([]);
  const [selected, setSelected] = useState(0);
  const [format, setFormat] = useState<ExportFormat>("jpeg");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const rectsRef = useRef<ReturnType<typeof cellRects>>([]);
  const size = COLLAGE_SIZES.find((s) => s.id === sizeId)!;
  const cells = layoutById(layout)!.cells.length;
  const bg = transparentBg ? "transparent" : background;

  useEffect(() => {
    const c = preview.current;
    if (!c) return;
    let alive = true;
    draw(c, { layout, w: size.w, h: size.h, gap, padding, radius, background: bg, slots, selected, outline: true })
      .then((r) => { if (alive) rectsRef.current = r; })
      .catch((e) => alive && setMsg(e instanceof Error ? e.message : String(e)));
    return () => { alive = false; };
  }, [layout, size, gap, padding, radius, bg, slots, selected]);

  const put = (assets: Asset[]) => {
    setSlots((prev) => {
      const next = [...prev];
      let i = 0;
      for (const a of assets) {
        while (i < Math.max(cells, next.length) && next[i]) i++;
        next[i] = { asset: a, focusX: 0.5, focusY: 0.5, zoom: 1 };
      }
      return next;
    });
  };

  const s = slots[selected] ?? null;
  const setSlot = (patch: Partial<Slot>) => setSlots((p) => p.map((x, i) => (i === selected && x ? { ...x, ...patch } : x)));
  const filled = slots.slice(0, cells).filter(Boolean).length;

  const exportIt = async (toLibrary: boolean) => {
    const operation = beginToolOperation();
    setBusy(true);
    try {
      let c = canvas(size.w, size.h);
      await draw(c, { layout, w: size.w, h: size.h, gap, padding, radius, background: bg, slots, selected: -1, outline: false });
      if (toLibrary) { addAsset({ name: "Collage.png", dataUrl: c.toDataURL("image/png"), width: c.width, height: c.height }); setMsg("Added the collage to the asset library."); }
      else {
        if (format === "jpeg") c = flatten(c, transparentBg ? "#ffffff" : background);
        const blob = await canvasBlob(c, format, 0.92);
        const name = `collage-${size.w}x${size.h}.${format === "jpeg" ? "jpg" : format}`;
        downloadFile(name, blob, blob.type, operation.download);
        if (blob.size) operation.success();
        setMsg(`Saved ${name} (${Math.max(1, Math.round(blob.size / 1024))} KB).`);
      }
    } catch (e) { if (!toLibrary) operation.failure(); setMsg(e instanceof Error ? e.message : "Saving failed."); }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <FilePicker label="Add photos" hint="They also go into the shared asset library for this visit." onFiles={async (files) => {
        setBusy(true);
        const r = await addFiles(files);
        put(r.added);
        setMsg([r.added.length ? `Added ${r.added.length} photo${r.added.length === 1 ? "" : "s"}.` : "", ...r.errors].filter(Boolean).join(" "));
        setBusy(false);
      }} disabled={busy} />

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">Layout
          <select className={inputClass} value={layout} onChange={(e) => { setLayout(e.target.value); setSelected(0); }}>
            {LAYOUTS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
          </select>
        </label>
        <label className="text-sm">Size
          <select className={inputClass} value={sizeId} onChange={(e) => setSizeId(e.target.value)}>
            {COLLAGE_SIZES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <label className="text-sm">Gap (px)<input type="number" className={`${inputClass} !w-24`} min={0} max={200} value={gap} onChange={(e) => { const v = e.target.valueAsNumber; if (v >= 0 && v <= 200) setGap(v); }} /></label>
        <label className="text-sm">Border (px)<input type="number" className={`${inputClass} !w-24`} min={0} max={300} value={padding} onChange={(e) => { const v = e.target.valueAsNumber; if (v >= 0 && v <= 300) setPadding(v); }} /></label>
        <label className="text-sm">Rounded corners (px)<input type="number" className={`${inputClass} !w-24`} min={0} max={500} value={radius} onChange={(e) => { const v = e.target.valueAsNumber; if (v >= 0 && v <= 500) setRadius(v); }} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="color" className="h-8 w-10 rounded border" value={background} onChange={(e) => setBackground(e.target.value)} disabled={transparentBg} /> Background</label>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={transparentBg} onChange={(e) => setTransparentBg(e.target.checked)} /> Transparent</label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <canvas
          ref={preview}
          data-testid="collage-preview"
          role="img"
          aria-label={`Collage preview, ${filled} of ${cells} photos placed. Click a cell to select it.`}
          className="mx-auto max-h-[70vh] w-auto max-w-full rounded-lg border bg-[repeating-conic-gradient(#e5e7eb_0_25%,#fff_0_50%)] bg-[length:20px_20px]"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - r.left) / r.width) * size.w, y = ((e.clientY - r.top) / r.height) * size.h;
            const i = rectsRef.current.findIndex((c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
            if (i >= 0) setSelected(i);
          }}
        />
        <aside className="space-y-3 rounded-xl border p-3 text-sm">
          <label className="block">Cell
            <select className={inputClass} value={selected} onChange={(e) => setSelected(Number(e.target.value))}>
              {Array.from({ length: cells }, (_, i) => <option key={i} value={i}>Photo {i + 1}{slots[i] ? `: ${slots[i]!.asset.name}` : " (empty)"}</option>)}
            </select>
          </label>
          {s ? (
            <>
              <label className="block text-xs">Zoom {s.zoom.toFixed(1)}×<input type="range" className="w-full" min={1} max={4} step={0.1} value={s.zoom} onChange={(e) => setSlot({ zoom: Number(e.target.value) })} /></label>
              <label className="block text-xs">Left ↔ right<input type="range" className="w-full" min={0} max={1} step={0.01} value={s.focusX} onChange={(e) => setSlot({ focusX: Number(e.target.value) })} /></label>
              <label className="block text-xs">Top ↕ bottom<input type="range" className="w-full" min={0} max={1} step={0.01} value={s.focusY} onChange={(e) => setSlot({ focusY: Number(e.target.value) })} /></label>
              <div className="flex flex-wrap gap-1">
                <Button className="!px-2 !py-1 text-xs" disabled={selected === 0} onClick={() => { setSlots((p) => { const n = [...p]; [n[selected - 1], n[selected]] = [n[selected], n[selected - 1] ?? null]; return n; }); setSelected(selected - 1); }}>Swap with previous</Button>
                <Button className="!px-2 !py-1 text-xs" disabled={selected >= cells - 1} onClick={() => { setSlots((p) => { const n = [...p]; [n[selected + 1], n[selected]] = [n[selected], n[selected + 1] ?? null]; return n; }); setSelected(selected + 1); }}>Swap with next</Button>
                <Button className="!px-2 !py-1 text-xs" onClick={() => setSlots((p) => p.map((x, i) => (i === selected ? null : x)))}>Empty this cell</Button>
              </div>
            </>
          ) : <p className="text-xs text-muted-foreground">This cell is empty. Add photos above or choose one from the library below.</p>}
        </aside>
      </div>

      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Shared asset library</summary>
        <AssetPanel compact onPick={(a) => setSlots((p) => { const n = [...p]; n[selected] = { asset: a, focusX: 0.5, focusY: 0.5, zoom: 1 }; return n; })} pickLabel="Put in selected cell" />
      </details>

      <section aria-label="Save" className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
        <label className="text-sm">Format
          <select className={inputClass} value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
            <option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option>
          </select>
        </label>
        <Button variant="primary" disabled={busy || filled === 0} onClick={() => void exportIt(false)}>Download collage</Button>
        <Button disabled={busy || filled === 0} onClick={() => void exportIt(true)}>Add to asset library</Button>
        {filled < cells && filled > 0 && <span className="text-xs text-muted-foreground">{cells - filled} empty cell{cells - filled === 1 ? "" : "s"} will show the background.</span>}
      </section>
      <p role="status" className="text-sm">{msg}</p>
    </div>
  );
}
