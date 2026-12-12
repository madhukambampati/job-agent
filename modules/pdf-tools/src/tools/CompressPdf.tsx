import { useRef, useState } from "react";
import { Button, CompressionResult, Field, inputClass, SendTo } from "@platform/ui";
import { addRasterPage, newPdf, openPdf, savePdf } from "../engine";
import { rasterize } from "../browser/pdfjs";
import { errorText, formatBytes, outName, pdfBlob, PdfFileList, PdfPicker, usePdfList } from "../components/pdf-list";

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
  const [result, setResult] = useState<{ file: File; note: string; targetBytes?: number } | null>(null);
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
    setResult(null);
    const original = it.bytes.length;
    const done = async (bytes: Uint8Array, note: string, suffix = "-compressed") => {
      const reopened = await openPdf(bytes, bytes === it.bytes ? it.password : undefined);
      if (reopened.getPageCount() !== it.pages) throw new Error("The saved PDF page count could not be verified. Keep the original.");
      if (stop.current) throw new Stopped();
      setResult({ file: new File([pdfBlob(bytes)], outName(it.file.name, suffix), { type: "application/pdf" }), note, ...(mode === "target" ? { targetBytes: maxBytes } : {}) });
    };
    try {
      if (mode === "clean") {
        const b = await cleaned();
        if (b.length >= original && !it.password) await done(it.bytes, `Already as small as clean-up can make it (${exact(original)}), so it is unchanged. Try "Pages as pictures" for scanned documents.`, "");
        else await done(b, `${exact(b.length)}, ${pct(b.length, original)} of the original. Text and links are kept.`);
      } else if (mode === "images") {
        const b = await asPictures(dpi, quality / 100, "Redrawing");
        await done(b, `${exact(b.length)}, ${pct(b.length, original)} of the original. Pages are pictures: selectable text, links, form fields and screen-reader text are lost.`);
      } else {
        // 1. Lossless clean-up may already be enough.
        const c = await cleaned();
        if (original <= maxBytes && !it.password) return await done(it.bytes, `Already under the limit (${exact(original)}), so it is unchanged.`, "");
        if (c.length <= maxBytes) return await done(c, `${exact(c.length)}: clean-up alone was enough, so text and links are kept.`);
        // 2. Highest resolution that fits at low quality, then the best quality that still fits.
        let best: { b: Uint8Array; d: number; q: number } | null = null;
        let smallest = { b: c, d: 0 };
        for (const d of TARGET_DPIS) {
          const b = await asPictures(d, 0.2, `Trying ${d} DPI`);
          if (b.length < smallest.b.length) smallest = { b, d };
          if (b.length <= maxBytes) {
            best = { b, d, q: 0.2 };
            break;
          }
        }
        if (!best) {
          await done(smallest.b, `The requested limit was not reached. The smallest attempt is ${formatBytes(smallest.b.length)} (${exact(smallest.b.length)}). ${smallest.d ? `At ${smallest.d} DPI and low JPEG quality, pages are pictures: selectable text, links, form fields and screen-reader text are lost.` : "Clean-up keeps text and links."} Keep the original, split the PDF, or remove pages you do not need.`, "-size-attempt");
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
        await done(best.b, `${exact(best.b.length)} at ${best.d} DPI, JPEG quality ${Math.round(best.q * 100)}. Pages are pictures: selectable text, links, form fields and screen-reader text are lost.`, `-${Math.round(max)}kb`);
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
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={(f) => { list.add(f); setResult(null); setError(null); }} disabled={Boolean(busy)} />
      <PdfFileList list={list} label="Chosen PDF" disabled={Boolean(busy)} />
      <section aria-labelledby="compress-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="compress-options" className="font-semibold">Choose your compression goal</h2>
        <fieldset className="space-y-2 text-sm" disabled={Boolean(busy)}>
          <legend className="sr-only">Compression method</legend>
          {([
            ["clean", "Preserve quality — Clean up (keeps text)", "The safe default: removes unused and duplicate data. Nothing visible changes, but savings are often small."],
            ["images", "Pages as pictures — Make scans smaller", "Redraws each page as a JPEG. Text can no longer be selected or searched; quality may decrease."],
            ["target", "Fit a size limit", "Tries clean-up first, then pages as pictures at the best quality that fits."],
          ] as const).map(([v, label, hint]) => (
            <label key={v} className="flex items-start gap-2">
              <input type="radio" name="compress-mode" className="mt-1 accent-[var(--primary)]" checked={mode === v} onChange={() => setMode(v)} />
              <span>{label}<span className="block text-xs text-muted-foreground">{hint}</span></span>
            </label>
          ))}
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
        </fieldset>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={!it || Boolean(busy) || Boolean(maxError)} onClick={() => void run()}>
            {busy ? "Compressing…" : mode === "target" && !maxError ? `Compress to under ${max} KB` : "Compress PDF"}
          </Button>
          {busy && <Button onClick={() => (stop.current = true)}>Stop</Button>}
        </div>
        <p role="status" aria-live="polite" className="text-sm text-muted-foreground">{busy ?? ""}</p>
        {it && <p className="text-xs text-muted-foreground">Original: {formatBytes(it.file.size)} ({exact(it.file.size)}).</p>}
      </section>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      {result && it && <>
        <CompressionResult original={it.file} processed={result.file} targetBytes={result.targetBytes} quality={result.note} onRetry={() => setResult(null)} />
        <SendTo files={[result.file.size < it.file.size && (!result.targetBytes || result.file.size <= result.targetBytes) ? result.file : it.file]} />
      </>}
    </div>
  );
}

const pct = (a: number, b: number) => `${Math.round((a / b) * 100)}%`;
