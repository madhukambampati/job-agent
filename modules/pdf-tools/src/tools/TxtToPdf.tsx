import { useState } from "react";
import { Button, Field, inputClass } from "@platform/ui";
import { FilePicker } from "@platform/image-tools/ui";
import { savePdf, textToPdf, type TextToPdfOptions } from "../engine";
import { errorText, outName, pdfBlob, PdfResults } from "../components/pdf-list";
import { usePdfResults } from "../components/usePdfOutput";

const MAX_TEXT_BYTES = 5 * 1024 * 1024;

/** Turns plain text into a PDF with one of the built-in PDF fonts. */
export default function TxtToPdf() {
  const [text, setText] = useState("");
  const [name, setName] = useState("text.txt");
  const [font, setFont] = useState<TextToPdfOptions["font"]>("helvetica");
  const [fontSize, setFontSize] = useState(11);
  const [pageSize, setPageSize] = useState<TextToPdfOptions["pageSize"]>("a4");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const { results, error, beginExport, clearResults, setInputError } = usePdfResults([text, name, font, fontSize, pageSize]);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    clearResults();
    setInputError(null);
    if (f.size > MAX_TEXT_BYTES) return setInputError("This text file is larger than 5 MB.");
    setLoading(true);
    try {
      setText(await f.text());
      setName(f.name);
    } catch {
      setInputError("Could not open this file.");
    } finally {
      setLoading(false);
    }
  };

  const run = async () => {
    setBusy(true);
    const { setResults, setError } = beginExport();
    setResults([]);
    try {
      const doc = await textToPdf(text, { font, fontSize, pageSize, margin: 56 });
      const bytes = await savePdf(doc);
      setResults([{ name: outName(name, ""), blob: pdfBlob(bytes), note: `${doc.getPageCount()} page${doc.getPageCount() === 1 ? "" : "s"}` }]);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <FilePicker accept="text/plain,.txt,.md,.csv,.log" label="Choose a text file" hint="Or type or paste below. Nothing is uploaded." onFiles={(f) => void load(f)} disabled={busy || loading} />
      <Field label="Text" hint="A form-feed character starts a new page.">
        {(p) => <textarea {...p} readOnly={loading} rows={12} className={`${inputClass} font-mono`} value={text} onChange={(e) => setText(e.target.value)} />}
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Font">
          {(p) => (
            <select {...p} className={inputClass} value={font} onChange={(e) => setFont(e.target.value as typeof font)}>
              <option value="helvetica">Helvetica (sans-serif)</option>
              <option value="times">Times (serif)</option>
              <option value="courier">Courier (monospaced)</option>
            </select>
          )}
        </Field>
        <Field label="Text size">
          {(p) => (
            <select {...p} className={inputClass} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))}>
              {[9, 10, 11, 12, 14, 16].map((s) => <option key={s} value={s}>{s} pt</option>)}
            </select>
          )}
        </Field>
        <Field label="Page size">
          {(p) => (
            <select {...p} className={inputClass} value={pageSize} onChange={(e) => setPageSize(e.target.value as typeof pageSize)}>
              <option value="a4">A4</option>
              <option value="letter">US Letter</option>
              <option value="legal">US Legal</option>
            </select>
          )}
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">The built-in PDF fonts cover English and Western European languages only. For other scripts, such as Hindi or Telugu, use your browser's Print → Save as PDF instead.</p>
      <Button variant="primary" disabled={!text.trim() || busy || loading} onClick={() => void run()}>
        {busy ? "Making PDF…" : "Make PDF"}
      </Button>
      <PdfResults results={results} zipName="text.zip" error={error} />
    </div>
  );
}
