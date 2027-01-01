import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { addPageNumbers, openPdf, pageLabel, parseRanges, savePdf, type NumberPosition } from "../engine";
import { errorText, outName, pdfBlob, PdfFileList, PdfPicker, PdfResults, usePdfList } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

const FORMATS = ["{n}", "Page {n}", "Page {n} of {total}", "{n} / {total}"];
const POSITIONS: [NumberPosition, string][] = [
  ["bottom-center", "Bottom centre"],
  ["bottom-right", "Bottom right"],
  ["bottom-left", "Bottom left"],
  ["top-center", "Top centre"],
  ["top-right", "Top right"],
  ["top-left", "Top left"],
];

/** Adds page numbers to a PDF. */
export default function PdfPageNumbers() {
  const list = usePdfList(false);
  const it = list.ready[0];
  const [position, setPosition] = useState<NumberPosition>("bottom-center");
  const [format, setFormat] = useState(FORMATS[1]!);
  const [start, setStart] = useState("1");
  const [skip, setSkip] = useState("");
  const [countSkipped, setCountSkipped] = useState(true);
  const [fontSize, setFontSize] = useState(10);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport } = usePdfResults([list.items, position, format, start, skip, countSkipped, fontSize]);

  const startNum = Number(start);
  const startError = !Number.isInteger(startNum) || startNum < 0 || startNum > 100_000 ? "Enter a whole number." : undefined;
  const parsedSkip = it?.pages && skip.trim() ? parseRanges(skip, it.pages) : null;
  const skipError = parsedSkip && !parsedSkip.ok ? parsedSkip.error : undefined;

  const run = async () => {
    if (!it?.bytes) return;
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const doc = await openPdf(it.bytes, it.password);
      const skipSet = new Set(parsedSkip?.ok ? parsedSkip.ranges.flat() : []);
      await addPageNumbers(doc, { position, format, start: startNum, skip: skipSet, countSkipped, fontSize, margin: 24 });
      const bytes = await savePdf(doc);
      const count = it.pages! - skipSet.size;
      setResults([{ name: outName(it.file.name, "-numbered"), blob: pdfBlob(bytes), note: `${count} page${count === 1 ? "" : "s"} numbered` }]);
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
      <section aria-labelledby="number-options" className="space-y-3 rounded-2xl border bg-card p-4">
        <h2 id="number-options" className="font-semibold">Page numbers</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Position">
            {(p) => (
              <select {...p} className={inputClass} value={position} onChange={(e) => setPosition(e.target.value as NumberPosition)}>
                {POSITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            )}
          </Field>
          <Field label="Style">
            {(p) => (
              <select {...p} className={inputClass} value={format} onChange={(e) => setFormat(e.target.value)}>
                {FORMATS.map((f) => <option key={f} value={f}>{pageLabel(f, 3, 10)}</option>)}
              </select>
            )}
          </Field>
          <Field label="Text size">
            {(p) => (
              <select {...p} className={inputClass} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))}>
                {[8, 9, 10, 11, 12, 14, 16].map((s) => <option key={s} value={s}>{s} pt</option>)}
              </select>
            )}
          </Field>
          <Field label="First number" error={startError}>
            {(p) => <input {...p} inputMode="numeric" className={inputClass} value={start} onChange={(e) => setStart(e.target.value)} />}
          </Field>
          <Field label="Pages to leave unnumbered (optional)" error={skipError} hint="For example 1 for a cover page." className="sm:col-span-2">
            {(p) => <input {...p} className={inputClass} value={skip} onChange={(e) => setSkip(e.target.value)} placeholder="1" />}
          </Field>
        </div>
        {skip.trim() && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 accent-[var(--primary)]" checked={countSkipped} onChange={(e) => setCountSkipped(e.target.checked)} />
            <span>Count unnumbered pages <span className="block text-xs text-muted-foreground">With a cover, the next page is numbered 2 rather than 1.</span></span>
          </label>
        )}
        <Button variant="primary" disabled={!it || busy || Boolean(startError || skipError)} onClick={() => void run()}>
          {busy ? "Adding numbers…" : "Add page numbers"}
        </Button>
      </section>
      <PdfResults busy={Boolean(busy)} onRestart={list.clear} results={results} zipName="numbered.zip" error={error} />
    </div>
  );
}
