import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { bookletSheets, cropPages, layoutPages, N_UP, nUpSheets, openPdf, PAPER, resizeSheets, savePdf, type Margins, type NUp } from "../engine";
import { renderPage } from "../browser/pdfjs";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";
import { PagesField, usePagesValue } from "../components/pages-field";

export type LayoutMode = "n-up" | "booklet" | "resize" | "margins" | "crop";

const MM = 72 / 25.4;
const SHEETS = ["A4", "Letter", "A3", "A5", "Legal"] as const;

/** Finds the white border around the content of all pages, in points, as displayed. */
async function detectMargins(view: NonNullable<ReturnType<typeof usePdfList>["ready"][number]["view"]>, pages: number): Promise<Margins> {
  const m = { top: Infinity, right: Infinity, bottom: Infinity, left: Infinity };
  const dpi = 36, k = 72 / dpi;
  for (let i = 0; i < Math.min(pages, 50); i++) {
    const { canvas } = await renderPage(view, i, dpi);
    const { width: w, height: h } = canvas;
    const d = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = (y * w + x) * 4;
      if (d[p]! < 235 || d[p + 1]! < 235 || d[p + 2]! < 235) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    canvas.width = canvas.height = 0;
    if (x1 < 0) continue; // blank page
    m.left = Math.min(m.left, x0 * k); m.top = Math.min(m.top, y0 * k); m.right = Math.min(m.right, (w - 1 - x1) * k); m.bottom = Math.min(m.bottom, (h - 1 - y1) * k);
  }
  const pad = 2 * MM; // keep a little breathing room
  const f = (v: number) => (Number.isFinite(v) ? Math.max(0, Math.floor(v - pad)) : 0);
  return { top: f(m.top), right: f(m.right), bottom: f(m.bottom), left: f(m.left) };
}

/** Changes how pages sit on paper: pages per sheet, booklets, paper size, margins and cropping. */
export default function LayoutPdf({ mode }: { mode: LayoutMode }) {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [per, setPer] = useState<NUp>(mode === "n-up" ? 2 : 2);
  const [sheet, setSheet] = useState<(typeof SHEETS)[number]>("A4");
  const [landscape, setLandscape] = useState(true);
  const [marginMm, setMarginMm] = useState(mode === "margins" ? 15 : 0);
  const [crop, setCrop] = useState<Margins>({ top: 0, right: 0, bottom: 0, left: 0 });
  const [pagesText, setPagesText] = useState("");
  const [busy, setBusy] = useState("");
  const { results, error, beginExport, setInputError } = usePdfResults([list.items, mode, per, sheet, landscape, marginMm, crop, pagesText]);
  const pv = usePagesValue(pagesText, it?.pages);

  const run = async () => {
    if (!it?.bytes) return;
    setBusy("Working…");
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const src = await openPdf(it.bytes, it.password);
      const n = src.getPageCount();
      const size = PAPER[sheet]!;
      let bytes: Uint8Array, note: string, suffix: string;
      if (mode === "crop") {
        cropPages(src, { top: crop.top * MM, right: crop.right * MM, bottom: crop.bottom * MM, left: crop.left * MM }, pv.set ?? undefined);
        bytes = await savePdf(src); suffix = "-cropped"; note = "Cropped: the hidden edges are still in the file, just not shown or printed";
      } else {
        const sheets = mode === "n-up" ? nUpSheets(n, per, size, landscape) : mode === "booklet" ? bookletSheets(n, size) : resizeSheets(src, mode === "resize" ? size : null, marginMm * MM);
        bytes = await savePdf(await layoutPages(src, sheets));
        suffix = mode === "n-up" ? `-${per}-up` : mode === "booklet" ? "-booklet" : mode === "resize" ? `-${sheet.toLowerCase()}` : "-margins";
        note = mode === "booklet" ? `${sheets.length / 2} sheet${sheets.length === 2 ? "" : "s"} of paper. Print on both sides, flip on the short edge, then fold.` : `${sheets.length} page${sheets.length === 1 ? "" : "s"}`;
      }
      setResults([{ name: outName(it.file.name, suffix), blob: pdfBlob(bytes), note }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy("");
    }
  };

  const detect = async () => {
    if (!it?.view || !it.pages) return;
    setBusy("Looking for white margins…"); setInputError(null);
    try {
      const m = await detectMargins(it.view, it.pages);
      setCrop({ top: Math.floor(m.top / MM), right: Math.floor(m.right / MM), bottom: Math.floor(m.bottom / MM), left: Math.floor(m.left / MM) });
    } catch (e) { setInputError(errorText(e)); }
    setBusy("");
  };

  const sheetSelect = <Field label="Paper size">{(p) => <select {...p} className={inputClass} value={sheet} onChange={(e) => setSheet(e.target.value as typeof sheet)}>{SHEETS.map((s) => <option key={s} value={s}>{s}</option>)}</select>}</Field>;
  const num = (label: string, key: keyof Margins) => (
    <Field label={label}>{(p) => <input {...p} inputMode="numeric" className={inputClass} value={crop[key]} onChange={(e) => setCrop({ ...crop, [key]: Math.min(500, Number(e.target.value.replace(/[^\d]/g, "")) || 0) })} />}</Field>
  );

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => { list.add(f); setCrop({ top: 0, right: 0, bottom: 0, left: 0 }); }} disabled={!!busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      {it && (
        <section aria-labelledby="layout-options" className="space-y-3 rounded-2xl border bg-card p-4">
          <h2 id="layout-options" className="font-semibold">Options</h2>
          {mode === "n-up" && (
            <div className="grid max-w-2xl gap-3 sm:grid-cols-3">
              <Field label="Pages per sheet">{(p) => <select {...p} className={inputClass} value={per} onChange={(e) => { const v = Number(e.target.value) as NUp; setPer(v); setLandscape(v === 2 || v === 6); }}>{Object.keys(N_UP).map((k) => <option key={k} value={k}>{k}</option>)}</select>}</Field>
              {sheetSelect}
              <Field label="Sheet">{(p) => <select {...p} className={inputClass} value={landscape ? "l" : "p"} onChange={(e) => setLandscape(e.target.value === "l")}><option value="l">Landscape</option><option value="p">Portrait</option></select>}</Field>
              <p className="text-sm text-muted-foreground sm:col-span-3">{it.pages} pages → {Math.ceil(it.pages! / per)} sheet{Math.ceil(it.pages! / per) === 1 ? "" : "s"}. Pages are scaled down to fit and keep their shape.</p>
            </div>
          )}
          {mode === "booklet" && (
            <div className="max-w-2xl space-y-2">
              <div className="max-w-48">{sheetSelect}</div>
              <p className="text-sm text-muted-foreground">Two pages go side by side on each side of the sheet, in folding order; blank pages are added to make a multiple of four. Print double-sided, flipping on the short edge, fold the stack in half and staple.</p>
            </div>
          )}
          {mode === "resize" && (
            <div className="max-w-2xl space-y-2">
              <div className="max-w-48">{sheetSelect}</div>
              <p className="text-sm text-muted-foreground">Each page is scaled to fit the new paper and centred; landscape pages get landscape paper. Nothing is cut off.</p>
            </div>
          )}
          {mode === "margins" && (
            <Field label="Margin to add (mm, each side)" className="max-w-48">{(p) => <select {...p} className={inputClass} value={marginMm} onChange={(e) => setMarginMm(Number(e.target.value))}>{[5, 10, 15, 20, 25, 30, 40, 50].map((m) => <option key={m} value={m}>{m} mm</option>)}</select>}</Field>
          )}
          {mode === "crop" && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">How much to cut from each edge, in millimetres, as the page is shown.</p>
              <div className="grid max-w-2xl grid-cols-2 gap-3 sm:grid-cols-4">{num("Top", "top")}{num("Right", "right")}{num("Bottom", "bottom")}{num("Left", "left")}</div>
              <Button onClick={() => void detect()} disabled={!!busy}>Detect white margins</Button>
              <PagesField label="Only these pages (empty for all)" value={pagesText} onChange={setPagesText} error={pv.error} />
            </div>
          )}
          <Button variant="primary" disabled={!!busy || !!pv.error || (mode === "crop" && !Object.values(crop).some(Boolean))} onClick={() => void run()}>
            {busy || { "n-up": "Make N-up PDF", booklet: "Make booklet", resize: `Resize to ${sheet}`, margins: "Add margins", crop: "Crop PDF" }[mode]}
          </Button>
        </section>
      )}
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="layout.zip" error={error} />
    </div>
  );
}
