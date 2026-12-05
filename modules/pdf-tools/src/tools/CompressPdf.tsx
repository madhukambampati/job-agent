import { useRef, useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { addRasterPage, newPdf, openPdf, savePdf } from "../engine";
import { rasterize } from "../browser/pdfjs";
import { errorText, formatBytes, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";

type Mode = "clean" | "images" | "target";

const exact = (n: number) => `${n.toLocaleString()} bytes`;
/** Resolutions tried, best first, when aiming for a size. */
const TARGET_DPIS = [150, 120, 100, 85, 72, 60, 50];

class Stopped extends Error {}

/**
 * Makes a PDF smaller. "Clean up" keeps everything (text stays selectable) and only removes unused
 * data. "Pages as pictures" and "Fit a size" redraw each page as a JPEG, which shrinks scanned
 * documents a lot but makes the text unselectable.
 */
export default function CompressPdf({ defaultMode = "clean", defaultMaxKb = 1000 }: { defaultMode?: Mode; defaultMaxKb?: number }) {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [dpi, setDpi] = useState(120);
  const [quality, setQuality] = useState(70);
  const [maxKb, setMaxKb] = useState(String(defaultMaxKb));
  const [busy, setBusy] = useState<string | null>(null);
  const [results, setResults] = useState<PdfResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const stop = useRef(false);

  const max = Number(maxKb);
  const maxError = mode === "target" && (!maxKb.trim() || !Number.isFinite(max) || max < 10 || max > 200_000) ? "Enter a size from 10 to 200,000 KB." : undefined;
  const maxBytes = Math.floor(max * 1000);

  /** Every page redrawn as a JPEG. */
  const asPictures = async (d: number, q: number, label: string) => {
    const doc = await newPdf();
    for (let i = 0; i < it!.pages!; i++) {
      if (stop.current) throw new Stopped();
      setBusy(`${label}: page ${i + 1} of ${it!.pages}…`);
      await addRasterPage(doc, await rasterize(it!.view!, i, d, q));
    }
    return savePdf(doc);
  };

  const cleaned = async () => {
    setBusy("Removing unused data…");
    return savePdf(await openPdf(it!.bytes!, it!.password));
  };

  const run = async () => {
    if (!it?.bytes || !it.view) return;
    stop.current = false;
    setError(null);
    setResults([]);
    const original = it.bytes.length;
    const done = (bytes: Uint8Array, note: string, suffix = "-compressed") => setResults([{ name: outName(it.file.name, suffix), blob: pdfBlob(bytes), note }]);
    try {
      if (mode === "clean") {
        const b = await cleaned();
        if (b.length >= original && !it.password) done(it.bytes, `Already as small as clean-up can make it (${exact(original)}), so it is unchanged. Try "Pages as pictures" for scanned documents.`, "");
        else done(b, `${exact(b.length)}, ${pct(b.length, original)} of the original. Text and links are kept.`);
      } else if (mode === "images") {
        const b = await asPictures(dpi, quality / 100, "Redrawing");
        done(b, `${exact(b.length)}, ${pct(b.length, original)} of the original. Text is no longer selectable.`);
      } else {
        // 1. Lossless clean-up may already be enough.
        const c = await cleaned();
        if (c.length <= maxBytes) return done(c, `${exact(c.length)}: clean-up alone was enough, so text and links are kept.`);
        if (original <= maxBytes && !it.password) return done(it.bytes, `Already under the limit (${exact(original)}), so it is unchanged.`, "");
        // 2. Highest resolution that fits at low quality, then the best quality that still fits.
        let best: { b: Uint8Array; d: number; q: number } | null = null;
        let smallest = Infinity;
        for (const d of TARGET_DPIS) {
          const b = await asPictures(d, 0.2, `Trying ${d} DPI`);
          smallest = Math.min(smallest, b.length);
          if (b.length <= maxBytes) {
            best = { b, d, q: 0.2 };
            break;
          }
        }
        if (!best) {
          setError(`This PDF can't be made smaller than about ${formatBytes(smallest)} (${exact(smallest)}) here, even at 50 DPI and low quality. Try splitting it, or removing pages you don't need.`);
          return;
        }
        let lo = 0.2, hi = 0.9;
        for (let step = 0; step < 4; step++) {
          const q = (lo + hi) / 2;
          const b = await asPictures(best.d, q, `Improving quality (${step + 1} of 4)`);
          if (b.length <= maxBytes) {
            best = { b, d: best.d, q };
            lo = q;
          } else hi = q;
        }
        done(best.b, `${exact(best.b.length)} at ${best.d} DPI, quality ${Math.round(best.q * 100)}. Text is no longer selectable.`, `-${Math.round(max)}kb`);
      }
    } catch (e) {
      if (e instanceof Stopped) setError("Stopped.");
      else setError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => { list.add(f); setResults([]); setError(null); }} disabled={Boolean(busy)} />
      <PdfFileList list={list} label="Chosen PDF" />
      <section aria-labelledby="compress-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="compress-options" className="font-semibold">How to compress</h2>
        <fieldset className="space-y-2 text-sm">
          <legend className="sr-only">Compression method</legend>
          {([
            ["clean", "Clean up (keeps text)", "Removes unused and duplicate data. Nothing visible changes, but savings are often small."],
            ["images", "Pages as pictures", "Redraws each page as a JPEG. Large savings for scans; text can no longer be selected or searched."],
            ["target", "Fit a size limit", "Tries clean-up first, then pages as pictures at the best quality that fits."],
          ] as const).map(([v, label, hint]) => (
            <label key={v} className="flex items-start gap-2">
              <input type="radio" name="compress-mode" className="mt-1 accent-[var(--primary)]" checked={mode === v} onChange={() => setMode(v)} />
              <span>{label}<span className="block text-xs text-muted-foreground">{hint}</span></span>
            </label>
          ))}
        </fieldset>
        {mode === "images" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Resolution">
              {(p) => (
                <select {...p} className={inputClass} value={dpi} onChange={(e) => setDpi(Number(e.target.value))}>
                  {[72, 100, 120, 150, 200].map((d) => <option key={d} value={d}>{d} DPI</option>)}
                </select>
              )}
            </Field>
            <Field label={`JPEG quality: ${quality}`}>
              {(p) => <input {...p} type="range" min={20} max={95} step={5} value={quality} onChange={(e) => setQuality(Number(e.target.value))} />}
            </Field>
          </div>
        )}
        {mode === "target" && (
          <Field label="Maximum size (KB)" error={maxError} hint="1 KB = 1000 bytes, so it passes either way a form counts. 1 MB = 1000 KB." className="max-w-xs">
            {(p) => <input {...p} inputMode="decimal" className={inputClass} value={maxKb} onChange={(e) => setMaxKb(e.target.value)} />}
          </Field>
        )}
        {mode !== "clean" && <p className="text-xs text-amber-700 dark:text-amber-400">Pages become pictures: text can't be selected, searched or read aloud by screen readers, and links and form fields are lost. Keep the original.</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!it || Boolean(busy) || Boolean(maxError)} onClick={() => void run()}>
            {busy ? "Compressing…" : mode === "target" && !maxError ? `Compress to under ${max} KB` : "Compress PDF"}
          </Button>
          {busy && <Button onClick={() => (stop.current = true)}>Stop</Button>}
        </div>
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{busy ?? ""}</p>
        {it && <p className="text-xs text-muted-foreground">Original: {formatBytes(it.file.size)} ({exact(it.file.size)}).</p>}
      </section>
      <PdfResults results={results} zipName="compressed.zip" error={error} />
    </div>
  );
}

const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
