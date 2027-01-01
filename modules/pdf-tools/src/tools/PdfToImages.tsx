import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { parseRanges } from "../engine";
import { canvasToBlob, renderPage } from "../browser/pdfjs";
import { errorText, outName, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

/** Saves PDF pages as JPG or PNG images, rendered in the browser. */
export default function PdfToImages({ defaultFormat = "image/jpeg" }: { defaultFormat?: "image/jpeg" | "image/png" }) {
  const list = usePdfList(false, "extract");
  const it = list.ready[0];
  const [format, setFormat] = useState(defaultFormat);
  const [dpi, setDpi] = useState(150);
  const [pages, setPages] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const { results, error, beginExport } = usePdfResults([list.items, format, dpi, pages]);

  const parsed = it?.pages && pages.trim() ? parseRanges(pages, it.pages) : null;
  const pageError = parsed && !parsed.ok ? parsed.error : undefined;
  const indices = !it?.pages ? [] : parsed?.ok ? [...new Set(parsed.ranges.flat())] : pages.trim() ? [] : Array.from({ length: it.pages }, (_, i) => i);

  const run = async () => {
    if (!it?.view) return;
    const { setResults, setError } = beginExport();
    setResults([]);
    const out: PdfResult[] = [];
    try {
      for (const [k, i] of indices.entries()) {
        setBusy(`Rendering page ${i + 1} (${k + 1} of ${indices.length})…`);
        const r = await renderPage(it.view, i, dpi);
        const blob = await canvasToBlob(r.canvas, format, 0.9);
        const note = `${r.canvas.width} × ${r.canvas.height}${Math.round(r.dpi) < dpi ? ` (lowered to ${Math.round(r.dpi)} DPI: the page is very large)` : ""}`;
        r.canvas.width = r.canvas.height = 0;
        out.push({ name: outName(it.file.name, `-page-${String(i + 1).padStart(String(it.pages).length, "0")}`, format === "image/png" ? "png" : "jpg"), blob, note });
      }
      setResults(out);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} disabled={Boolean(busy)} />
      <PdfFileList list={list} label="Chosen PDF" />
      <section aria-labelledby="img-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="img-options" className="font-semibold">Images</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Format">
            {(p) => (
              <select {...p} className={inputClass} value={format} onChange={(e) => setFormat(e.target.value as typeof format)}>
                <option value="image/jpeg">JPG (smaller)</option>
                <option value="image/png">PNG (sharper text)</option>
              </select>
            )}
          </Field>
          <Field label="Resolution" hint="150 DPI suits screens and forms; 300 DPI suits printing.">
            {(p) => (
              <select {...p} className={inputClass} value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                {[72, 100, 150, 200, 300].map((d) => <option key={d} value={d}>{d} DPI</option>)}
              </select>
            )}
          </Field>
          <Field label="Pages (optional)" error={pageError} hint="Leave empty for all pages.">
            {(p) => <input {...p} className={inputClass} value={pages} onChange={(e) => setPages(e.target.value)} placeholder="1-3, 5" />}
          </Field>
        </div>
        <Button variant="primary" disabled={!it || !indices.length || Boolean(busy)} onClick={() => void run()}>
          {busy ?? `Convert ${indices.length || ""} page${indices.length === 1 ? "" : "s"} to ${format === "image/png" ? "PNG" : "JPG"}`}
        </Button>
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{busy ? "" : results.length ? `${results.length} image${results.length === 1 ? "" : "s"} ready.` : ""}</p>
      </section>
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName={it ? outName(it.file.name, "-images", "zip") : "pages.zip"} error={error} />
    </div>
  );
}
