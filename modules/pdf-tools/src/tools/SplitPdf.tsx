import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { describePages, everyN, openPdf, parseRanges, pickPages, savePdf } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList, type PdfResult } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

type Mode = "each" | "every" | "ranges" | "extract";

/** Splits one PDF into several: every page, every N pages, or chosen ranges. Or extracts pages into one file. */
export default function SplitPdf({ defaultMode = "each" }: { defaultMode?: Mode }) {
  const list = usePdfList(false);
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [n, setN] = useState("2");
  const [ranges, setRanges] = useState("");
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items, mode, n, ranges]);
  const it = list.ready[0];
  const pages = it?.pages ?? 0;

  const nNum = Number(n);
  const nError = mode === "every" && (!Number.isInteger(nNum) || nNum < 1) ? "Enter a whole number of pages." : undefined;
  const parsed = (mode === "ranges" || mode === "extract") && pages ? parseRanges(ranges, pages) : null;
  const rangeError = parsed && !parsed.ok && ranges.trim() ? parsed.error : undefined;
  const groups = !pages ? [] : mode === "each" ? everyN(pages, 1) : mode === "every" ? (nError ? [] : everyN(pages, nNum)) : parsed?.ok ? (mode === "extract" ? [parsed.ranges.flat()] : parsed.ranges) : [];

  const split = async () => {
    if (!it) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const out: PdfResult[] = [];
      for (const g of groups) {
        const src = await openPdf(it.bytes!, it.password); // fresh copy: picking edits the source's annotations
        const bytes = await savePdf(await pickPages(src, g.map((index) => ({ index }))));
        out.push({ name: outName(it.file.name, `-pages-${describePages(g).replace(/, /g, "_")}`), blob: pdfBlob(bytes), note: `${g.length} page${g.length === 1 ? "" : "s"}` });
      }
      setResults(out);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <PdfPicker multiple={false} label="Choose a PDF" onFiles={list.add} disabled={busy} />
      <PdfFileList list={list} label="Chosen PDF" />
      <section aria-labelledby="split-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="split-options" className="font-semibold">How to split</h2>
        <fieldset className="space-y-1 text-sm">
          <legend className="sr-only">Split method</legend>
          {([["each", "Every page as its own PDF"], ["every", "Every N pages"], ["ranges", "Custom ranges, one PDF per range"], ["extract", "Extract chosen pages into one PDF"]] as const).map(([v, label]) => (
            <label key={v} className="flex items-center gap-2">
              <input type="radio" name="split-mode" className="accent-[var(--primary)]" checked={mode === v} onChange={() => setMode(v)} />
              {label}
            </label>
          ))}
        </fieldset>
        {mode === "every" && (
          <Field label="Pages per file" error={nError} className="max-w-48">
            {(p) => <input {...p} inputMode="numeric" className={inputClass} value={n} onChange={(e) => setN(e.target.value)} />}
          </Field>
        )}
        {(mode === "ranges" || mode === "extract") && (
          <Field label="Pages" error={rangeError} hint={mode === "ranges" ? "For example 1-3, 4-6, 7- makes three files." : "For example 1, 3, 5-7."} className="max-w-md">
            {(p) => <input {...p} className={inputClass} value={ranges} onChange={(e) => setRanges(e.target.value)} placeholder="1-3, 5, 8-" />}
          </Field>
        )}
        <Button variant="primary" disabled={!it || !groups.length || busy} onClick={() => void split()}>
          {busy ? "Splitting…" : groups.length ? (mode === "extract" ? `Extract ${groups[0]!.length} page${groups[0]!.length === 1 ? "" : "s"}` : `Split into ${groups.length} PDF${groups.length === 1 ? "" : "s"}`) : "Split"}
        </Button>
      </section>
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName={it ? outName(it.file.name, "-split", "zip") : "split.zip"} error={error} />
    </div>
  );
}
