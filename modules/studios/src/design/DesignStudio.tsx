import { useEffect, useMemo, useRef, useState } from "react";
import { Button, downloadFile, inputClass, readTextFile, useHandoff } from "@platform/ui";
import { getKV } from "@platform/storage";
import { AssetPanel, addFiles } from "../assets/AssetPanel";
import { importImage, measureText } from "../browser";
import { textOverflows } from "./text-layout";
import type { Asset } from "../assets/library";
import { DesignCanvas } from "./Canvas";
import { exportDesign, FORMATS, type DesignFormat } from "./exporting";
import { Layers, Properties } from "./Inspector";
import * as M from "./model";
import { SIZE_PRESETS, TEMPLATES } from "./templates";

const DRAFT_KEY = "studio.design.draft";
const REMEMBER_KEY = "studio.design.remember";
const readRemember = () => { try { return localStorage.getItem(REMEMBER_KEY) === "1"; } catch { return false; } };

function Thumb({ t }: { t: (typeof TEMPLATES)[number] }) {
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(M.pageToSvg(t.build(), 0, measureText))}`, [t]);
  return <img src={src} alt="" className="aspect-square w-full rounded border bg-white object-contain" />;
}

function StartPanel({ onStart }: { onStart: (d: M.Doc) => void }) {
  const [w, setW] = useState("1080");
  const [h, setH] = useState("1080");
  const [err, setErr] = useState("");
  const groups = [...new Set(TEMPLATES.map((t) => t.group))];
  return (
    <section aria-label="Start a design" className="space-y-4">
      {groups.map((g) => (
        <div key={g}>
          <h3 className="mb-2 font-semibold">{g}</h3>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {TEMPLATES.filter((t) => t.group === g).map((t) => (
              <li key={t.id}>
                <button type="button" className="w-full rounded-xl border p-2 text-start text-xs hover:border-primary" onClick={() => onStart(t.build())}>
                  <Thumb t={t} />
                  <span className="mt-1 block font-medium">{t.label}</span>
                  <span className="block text-muted-foreground">{t.size}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <form
        className="flex flex-wrap items-end gap-3 rounded-xl border p-3"
        aria-label="Custom size"
        onSubmit={(e) => {
          e.preventDefault();
          const W = Number(w), H = Number(h);
          if (!Number.isInteger(W) || !Number.isInteger(H) || W < 16 || H < 16 || W > M.MAX_SIDE || H > M.MAX_SIDE) { setErr(`Enter whole numbers from 16 to ${M.MAX_SIDE}.`); return; }
          onStart(M.blankDoc(W, H));
        }}
      >
        <label className="text-sm">Preset
          {/* Follows the width and height: typing a size of your own shows "Custom size" (QA audit). */}
          <select className={inputClass} onChange={(e) => { const p = SIZE_PRESETS[Number(e.target.value)]; if (p) { setW(String(p.w)); setH(String(p.h)); } }} value={(() => { const i = SIZE_PRESETS.findIndex((p) => String(p.w) === w.trim() && String(p.h) === h.trim()); return i >= 0 ? String(i) : ""; })()}>
            <option value="" disabled>{w.trim() || h.trim() ? "Custom size" : "Choose a size…"}</option>
            {SIZE_PRESETS.map((p, i) => <option key={p.label} value={i}>{p.label}</option>)}
          </select>
        </label>
        <label className="text-sm">Width (px)<input className={inputClass} inputMode="numeric" value={w} onChange={(e) => setW(e.target.value)} /></label>
        <label className="text-sm">Height (px)<input className={inputClass} inputMode="numeric" value={h} onChange={(e) => setH(e.target.value)} /></label>
        <Button type="submit" variant="primary">Start with a blank page</Button>
        {err && <p role="alert" className="w-full text-sm text-destructive">{err}</p>}
      </form>
    </section>
  );
}

export default function DesignStudio() {
  const [hist, setHist] = useState<M.History | null>(null);
  const [page, setPage] = useState(0);
  const [sel, setSel] = useState<string[]>([]);
  const [zoomPct, setZoomPct] = useState<number | "fit">("fit");
  const [grid, setGrid] = useState(false);
  const [gridSize, setGridSize] = useState(40);
  const [snap, setSnap] = useState(true);
  const [format, setFormat] = useState<DesignFormat>("png");
  const [scale, setScale] = useState(1);
  // Until the user chooses, a PDF gets every page (QA audit: a carousel should be one PDF), images this page.
  const [chosenPages, setWhich] = useState<"current" | "all" | null>(null);
  const whichPages = chosenPages ?? (format === "pdf" ? "all" : "current");
  const [transparent, setTransparent] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [remember, setRemember] = useState(readRemember);
  const dragStart = useRef<M.Doc | null>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const openIn = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<string | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const [areaW, setAreaW] = useState(900);
  const incoming = useRef(false);
  const editing = hist !== null;
  const handoffNote = useHandoff(files => { incoming.current = true; void (async () => {
    setBusy(true);
    try {
      const image = await importImage(files[0]!);
      const d = M.blankDoc(image.width, image.height);
      const element = M.makeElement("image", d, { src: image.dataUrl, name: image.name, x: 0, y: 0, w: image.width, h: image.height });
      setHist(M.initHistory(M.addElement(d, 0, element))); setSel([element.id]); setPage(0);
      setMsg(image.reduced ? "Image opened at the studio editing limit. The original file is unchanged." : "Image ready. Add text, shapes or another image.");
    } catch (e) { setMsg(e instanceof Error ? e.message : "That image could not be opened."); }
    setBusy(false);
  })(); });
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAreaW(el.clientWidth));
    ro.observe(el);
    setAreaW(el.clientWidth);
    return () => ro.disconnect();
  }, [editing]);

  // Restore a remembered draft once.
  useEffect(() => {
    if (!remember) return;
    void (async () => {
      try {
        const kv = await getKV();
        const raw = await kv.get<string>(DRAFT_KEY);
        if (raw && !hist && !incoming.current) { setHist(M.initHistory(M.parseDoc(raw))); setMsg("Restored the design you kept on this device."); }
      } catch { /* nothing usable saved */ }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the draft only while the user wants it kept.
  const present = hist?.present;
  useEffect(() => {
    const t = setTimeout(() => {
      void (async () => {
        try {
          const kv = await getKV();
          if (remember && present) await kv.set(DRAFT_KEY, M.serializeDoc(present));
          else if (!remember) await kv.del(DRAFT_KEY);
        } catch { /* storage unavailable or full */ }
      })();
    }, 600);
    return () => clearTimeout(t);
  }, [present, remember]);

  if (!hist) {
    return (
      <div className="space-y-4">
        <StartPanel onStart={(d) => { setHist(M.initHistory(d)); setPage(0); setSel([]); }} />
        <Button onClick={() => openIn.current?.click()}>Open a saved project (.json)</Button>
        <input ref={openIn} type="file" accept=".json,application/json" className="hidden" aria-label="Open a saved project" onChange={(e) => void openProject(e.target.files?.[0])} />
        <p role="status" className="text-sm">{msg}</p>
      </div>
    );
  }

  const doc = hist.present;
  const pg = Math.min(page, doc.pages.length - 1);
  const els = doc.pages[pg].elements;
  const selected = els.filter((e) => sel.includes(e.id));
  // Leave room for the canvas frame's padding and border.
  const fit = Math.max(0.05, Math.min(1, (areaW - 40) / doc.width, 640 / doc.height));
  const zoom = zoomPct === "fit" ? fit : zoomPct / 100;

  const apply = (fn: (d: M.Doc) => M.Doc) => {
    try { setHist((h) => (h ? M.commit(h, fn(h.present)) : h)); setMsg(""); }
    catch (e) { setMsg(e instanceof Error ? e.message : String(e)); }
  };
  const patch = (fn: (e: M.Element) => Partial<M.Element>) => apply((d) => M.updateElements(d, pg, sel, fn));

  const add = (type: M.ElementType, extra: Partial<M.Element> = {}) => {
    const el = M.makeElement(type, doc, extra);
    apply((d) => M.addElement(d, pg, el));
    setSel([el.id]);
  };

  const placeAsset = (a: Asset) => {
    const target = replaceTarget.current ?? (selected.length === 1 && selected[0].type === "image" ? selected[0].id : null);
    replaceTarget.current = null;
    if (target) { apply((d) => M.updateElements(d, pg, [target], () => ({ src: a.dataUrl, name: a.name }))); setSel([target]); return; }
    const k = Math.min((doc.width * 0.6) / a.width, (doc.height * 0.6) / a.height, 1);
    const w = Math.round(a.width * k), h = Math.round(a.height * k);
    add("image", { src: a.dataUrl, name: a.name, w, h, x: Math.round((doc.width - w) / 2), y: Math.round((doc.height - h) / 2) } as Partial<M.Element>);
  };

  async function openProject(f: File | undefined) {
    if (!f) return;
    try {
      const d = M.parseDoc(await readTextFile(f, M.MAX_PROJECT_BYTES));
      setHist(M.initHistory(d)); setPage(0); setSel([]); setMsg(`Opened ${d.title}.`);
    } catch (e) { setMsg(e instanceof Error ? e.message : "That file couldn't be opened."); }
  }

  const onKey = (e: React.KeyboardEvent) => {
    const mod = e.ctrlKey || e.metaKey;
    const step = e.shiftKey ? 10 : 1;
    const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[e.key] && sel.length) { e.preventDefault(); const [dx, dy] = arrows[e.key]; apply((d) => M.moveElements(d, pg, new Map(sel.map((id) => [id, { dx, dy }])))); }
    else if ((e.key === "Delete" || e.key === "Backspace") && sel.length) { e.preventDefault(); apply((d) => M.removeElements(d, pg, sel)); setSel([]); }
    else if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); setHist((h) => h && (e.shiftKey ? M.redo(h) : M.undo(h))); }
    else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); setHist((h) => h && M.redo(h)); }
    else if (mod && e.key.toLowerCase() === "d" && sel.length) { e.preventDefault(); duplicate(); }
    else if (mod && e.key.toLowerCase() === "a") { e.preventDefault(); setSel(els.filter((x) => !x.hidden).map((x) => x.id)); }
    else if (mod && e.key.toLowerCase() === "g") { e.preventDefault(); apply((d) => (e.shiftKey ? M.ungroup(d, pg, sel) : M.group(d, pg, sel))); }
    else if (e.key === "Escape") setSel([]);
  };

  const duplicate = () => {
    try { const r = M.duplicateElements(doc, pg, sel); setHist((h) => h && M.commit(h, r.doc)); setSel(r.ids); }
    catch (err) { setMsg(err instanceof Error ? err.message : String(err)); }
  };

  const doExport = async () => {
    setBusy(true); setMsg("Preparing your file…");
    try {
      const pages = whichPages === "all" ? doc.pages.map((_, i) => i) : [pg];
      const r = await exportDesign(doc, pages, format, scale, transparent);
      downloadFile(r.name, r.blob, r.blob.type);
      setMsg(`Saved ${r.name} (${Math.max(1, Math.round(r.blob.size / 1024))} KB).`);
    } catch (e) { setMsg(e instanceof Error ? e.message : "The export failed."); }
    setBusy(false);
  };

  const alignBtns: [M.AlignEdge, string][] = [["left", "Align left"], ["hcenter", "Align centre"], ["right", "Align right"], ["top", "Align top"], ["vcenter", "Align middle"], ["bottom", "Align bottom"]];
  const tb = "!px-2 !py-1 text-xs";

  return (
    <div className="space-y-3">
      {handoffNote && <p role="status" className="text-sm">{handoffNote}</p>}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3"><p className="min-w-0 flex-1 text-sm">Click an item on the canvas or choose it in Layers, then edit its Properties. Undo and Redo are in the toolbar.</p><Button variant="primary" disabled={busy} onClick={() => void doExport()}>Export design</Button></div>
      {els.some(e => e.type === "text" && !e.hidden && textOverflows(e, measureText)) && <p role="status" className="text-sm font-medium text-amber-800 dark:text-amber-300">Some text extends outside its box. Select the text and use Fit text to box, or adjust its dimensions before exporting.</p>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-sm">Design name<input className={`${inputClass} !py-1`} value={doc.title} maxLength={200} onChange={(e) => apply((d) => ({ ...d, title: e.target.value }))} /></label>
        <Button className={tb} onClick={() => { if (confirm("Start a new design? Unsaved changes to this one will be lost.")) { setHist(null); setSel([]); } }}>New design</Button>
        <Button className={tb} onClick={() => downloadFile(`${doc.title.replace(/[^\p{L}\p{N} _-]+/gu, "").trim() || "design"}.design.json`, M.serializeDoc(doc), "application/json")}>Save project</Button>
        <Button className={tb} onClick={() => openIn.current?.click()}>Open project</Button>
        <input ref={openIn} type="file" accept=".json,application/json" className="hidden" aria-label="Open a saved project" onChange={(e) => { void openProject(e.target.files?.[0]); e.target.value = ""; }} />
        <label className="flex items-center gap-1 text-xs">
          <input type="checkbox" checked={remember} onChange={(e) => { setRemember(e.target.checked); try { if (e.target.checked) localStorage.setItem(REMEMBER_KEY, "1"); else localStorage.removeItem(REMEMBER_KEY); } catch { /* unavailable */ } }} />
          Keep this design on this device (off: it's gone when you close the page; turning it off deletes the saved copy)
        </label>
      </div>

      <div role="toolbar" aria-label="Design tools" className="flex flex-wrap gap-1 rounded-xl border p-2">
        <Button className={tb} onClick={() => add("text")}>Add text</Button>
        <Button className={tb} onClick={() => add("rect")}>Add rectangle</Button>
        <Button className={tb} onClick={() => add("ellipse")}>Add circle</Button>
        <Button className={tb} onClick={() => add("line")}>Add line</Button>
        <Button className={tb} onClick={() => { replaceTarget.current = null; fileIn.current?.click(); }}>Add image</Button>
        <input ref={fileIn} type="file" accept="image/*,.heic,.heif" className="hidden" aria-label="Choose an image to place" onChange={async (e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          const r = await addFiles(files);
          if (r.errors.length) setMsg(r.errors.join(" "));
          for (const a of r.added) placeAsset(a);
        }} />
        <span className="mx-1 w-px bg-border" />
        <Button className={tb} disabled={!hist.past.length} onClick={() => setHist((h) => h && M.undo(h))}>Undo</Button>
        <Button className={tb} disabled={!hist.future.length} onClick={() => setHist((h) => h && M.redo(h))}>Redo</Button>
        <span className="mx-1 w-px bg-border" />
        <Button className={tb} disabled={!sel.length} onClick={duplicate}>Duplicate</Button>
        <Button className={tb} disabled={!sel.length} onClick={() => { apply((d) => M.removeElements(d, pg, sel)); setSel([]); }}>Delete</Button>
        <Button className={tb} disabled={sel.length < 2} onClick={() => apply((d) => M.group(d, pg, sel))}>Group</Button>
        <Button className={tb} disabled={!selected.some((e) => e.groupId)} onClick={() => apply((d) => M.ungroup(d, pg, sel))}>Ungroup</Button>
        <Button className={tb} disabled={!sel.length} onClick={() => apply((d) => M.reorder(d, pg, sel, "front"))}>Bring to front</Button>
        <Button className={tb} disabled={!sel.length} onClick={() => apply((d) => M.reorder(d, pg, sel, "back"))}>Send to back</Button>
        <span className="mx-1 w-px bg-border" />
        {alignBtns.map(([edge, label]) => (
          <Button key={edge} className={tb} disabled={!sel.length} onClick={() => apply((d) => M.moveElements(d, pg, M.alignMoves(d.pages[pg].elements, sel, edge, { x: 0, y: 0, w: d.width, h: d.height })))}>{label}</Button>
        ))}
        <Button className={tb} disabled={sel.length < 3} onClick={() => apply((d) => M.moveElements(d, pg, M.distributeMoves(d.pages[pg].elements, sel, "horizontal")))}>Space evenly across</Button>
        <Button className={tb} disabled={sel.length < 3} onClick={() => apply((d) => M.moveElements(d, pg, M.distributeMoves(d.pages[pg].elements, sel, "vertical")))}>Space evenly down</Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-xs">
        <label className="flex items-center gap-1">Zoom
          <select className={`${inputClass} !w-auto !py-1`} value={zoomPct} onChange={(e) => setZoomPct(e.target.value === "fit" ? "fit" : Number(e.target.value))}>
            <option value="fit">Fit ({Math.round(fit * 100)}%)</option>
            {[25, 50, 75, 100, 150, 200].map((z) => <option key={z} value={z}>{z}%</option>)}
          </select>
        </label>
        <label className="flex items-center gap-1"><input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Show grid</label>
        {grid && <label className="flex items-center gap-1">Grid size<input type="number" min={5} max={500} className={`${inputClass} !w-20 !py-1`} value={gridSize} onChange={(e) => { const v = e.target.valueAsNumber; if (v >= 5 && v <= 500) setGridSize(v); }} /></label>}
        <label className="flex items-center gap-1"><input type="checkbox" checked={snap} onChange={(e) => setSnap(e.target.checked)} /> Snap to guides{grid ? " and grid" : ""}</label>
        <label className="flex items-center gap-1">Page background
          <input type="color" className="h-7 w-10 rounded border" value={/^#[0-9a-f]{6}$/i.test(doc.pages[pg].background) ? doc.pages[pg].background : "#ffffff"} onChange={(e) => apply((d) => M.updatePage(d, pg, (p) => ({ ...p, background: e.target.value })))} />
        </label>
        <span className="text-muted-foreground">{doc.width} × {doc.height} px</span>
      </div>

      <nav aria-label="Pages" className="flex flex-wrap items-center gap-1 text-xs">
        {doc.pages.map((p, i) => (
          <Button key={p.id} className={tb} variant={i === pg ? "primary" : "secondary"} aria-current={i === pg ? "page" : undefined} onClick={() => { setPage(i); setSel([]); }}>Page {i + 1}</Button>
        ))}
        <Button className={tb} onClick={() => { apply((d) => M.addPage(d, pg)); setPage(pg + 1); setSel([]); }}>Add page</Button>
        <Button className={tb} onClick={() => { apply((d) => M.addPage(d, pg, pg)); setPage(pg + 1); setSel([]); }}>Duplicate page</Button>
        <Button className={tb} disabled={pg === 0} onClick={() => { apply((d) => M.movePage(d, pg, pg - 1)); setPage(pg - 1); }}>Move page left</Button>
        <Button className={tb} disabled={pg === doc.pages.length - 1} onClick={() => { apply((d) => M.movePage(d, pg, pg + 1)); setPage(pg + 1); }}>Move page right</Button>
        <Button className={tb} disabled={doc.pages.length < 2} onClick={() => { apply((d) => M.removePage(d, pg)); setPage(Math.max(0, pg - 1)); setSel([]); }}>Delete page</Button>
      </nav>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div ref={area} className="min-w-0">
        <DesignCanvas
          doc={doc} page={pg} selection={sel} setSelection={setSel} zoom={zoom} showGrid={grid} gridSize={gridSize} snap={snap} onKey={onKey}
          onLive={(fn) => setHist((h) => { if (!h) return h; dragStart.current ??= h.present; return M.replace(h, fn(h.present)); })}
          onCommit={() => { const s = dragStart.current; dragStart.current = null; if (s) setHist((h) => h && M.commitFrom(h, s)); }}
        />
        </div>
        <aside className="space-y-4">
          <section className="rounded-xl border p-3">
            <h3 className="mb-2 text-sm font-semibold">Properties</h3>
            <Properties selected={selected} elements={els} patch={patch} onReplaceImage={() => { replaceTarget.current = selected[0]?.id ?? null; fileIn.current?.click(); }} />
          </section>
          <section className="rounded-xl border p-3">
            <h3 className="mb-2 text-sm font-semibold">Layers</h3>
            <Layers
              elements={els} selection={sel}
              onSelect={(id, addSel) => setSel((s) => (addSel ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : M.expandToGroups(els, [id])))}
              onToggle={(id, what) => apply((d) => M.updateElements(d, pg, [id], (e) => ({ [what]: !e[what] || undefined })))}
              onOrder={(id, dir) => apply((d) => M.reorder(d, pg, [id], dir))}
            />
          </section>
        </aside>
      </div>

      <details className="rounded-xl border p-3">
        <summary className="cursor-pointer text-sm font-semibold">Images (shared asset library)</summary>
        <p className="my-2 text-xs text-muted-foreground">Choose "Place" to add an image, or to fill the selected image frame.</p>
        <AssetPanel onPick={placeAsset} pickLabel="Place" compact />
      </details>

      <section aria-label="Download" className="flex flex-wrap items-end gap-3 rounded-xl border p-3">
        <label className="text-sm">Format
          <select className={inputClass} value={format} onChange={(e) => setFormat(e.target.value as DesignFormat)}>
            {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </label>
        {format !== "svg" && (
          <label className="text-sm">Size
            <select className={inputClass} value={scale} onChange={(e) => setScale(Number(e.target.value))}>
              <option value={0.5}>Half ({Math.round(doc.width / 2)} × {Math.round(doc.height / 2)})</option>
              <option value={1}>Actual ({doc.width} × {doc.height})</option>
              <option value={2}>Double ({doc.width * 2} × {doc.height * 2})</option>
            </select>
          </label>
        )}
        {doc.pages.length > 1 && (
          <label className="text-sm">Pages
            <select className={inputClass} value={whichPages} onChange={(e) => setWhich(e.target.value as "current" | "all")}>
              <option value="current">This page</option>
              <option value="all">All {doc.pages.length} pages{format === "pdf" ? "" : " (ZIP)"}</option>
            </select>
          </label>
        )}
        {(format === "png" || format === "webp" || format === "svg") && (
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={transparent} onChange={(e) => setTransparent(e.target.checked)} /> Transparent background</label>
        )}
        <Button variant="primary" disabled={busy} onClick={() => void doExport()}>Download</Button>
      </section>
      <p role="status" className="text-sm">{msg}</p>
    </div>
  );
}
